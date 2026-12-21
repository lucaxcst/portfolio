/* Minimal runtime for the portfolio components: templates with {{holes}},
   <sc-if>, <sc-for>, <dc-import>, onClick / onChange, and class components
   with state, setState and lifecycle hooks. DOM updates use morphdom. */
(function () {
  'use strict';
  var REG = window.DC_COMPONENTS || {};
  var BOOL = { checked: 1, disabled: 1, selected: 1, hidden: 1, required: 1, readonly: 1 };
  var handlers = Object.create(null);
  var propStore = Object.create(null);
  var seq = 0;

  function esc(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function get(path, ctx) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    var parts = path.split('.'), o = ctx;
    for (var i = 0; i < parts.length; i++) { if (o == null) return undefined; o = o[parts[i]]; }
    return o;
  }

  /* ---------- template parsing ---------- */
  function attrs(s) {
    var out = {}, re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g, m;
    while ((m = re.exec(s))) out[m[1]] = m[2];
    return out;
  }
  function parse(src) {
    src = src.replace(/\s+hint-[a-z-]+="[^"]*"/g, '');
    var re = /<(\/?)(sc-if|sc-for|dc-import)\b([^>]*)>/g, root = { kids: [] }, stack = [root], last = 0, m;
    while ((m = re.exec(src))) {
      var top = stack[stack.length - 1];
      if (m.index > last) top.kids.push({ t: 'text', v: src.slice(last, m.index) });
      last = re.lastIndex;
      if (m[1]) { if (m[2] !== 'dc-import') stack.pop(); continue; }
      var a = attrs(m[3]);
      if (m[2] === 'dc-import') { top.kids.push({ t: 'imp', a: a }); continue; }
      var node = { t: m[2], a: a, kids: [] };
      top.kids.push(node); stack.push(node);
    }
    if (last < src.length) stack[stack.length - 1].kids.push({ t: 'text', v: src.slice(last) });
    return root.kids;
  }

  /* ---------- rendering to an HTML string ---------- */
  function renderText(s, ctx, inst) {
    s = s.replace(/\son([A-Z][a-zA-Z]*)="\{\{([^}]+)\}\}"/g, function (_, ev, p) {
      var fn = get(p, ctx);
      if (typeof fn !== 'function') return '';
      var id = inst.id + '-' + (inst.hn++);
      handlers[id] = fn; inst.hids.push(id);
      return ' data-on-' + ev.toLowerCase() + '="' + id + '"';
    });
    s = s.replace(/\s(checked|disabled|selected|hidden|required|readonly)="\{\{([^}]+)\}\}"/g, function (_, a, p) {
      var v = get(p, ctx);
      return v && v !== 'false' ? ' ' + a + '=""' : '';
    });
    return s.replace(/\{\{([^}]+)\}\}/g, function (_, p) {
      var v = get(p, ctx);
      return v == null || typeof v === 'function' ? '' : esc(v);
    });
  }
  function render(nodes, ctx, inst) {
    var out = '';
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.t === 'text') out += renderText(n.v, ctx, inst);
      else if (n.t === 'sc-if') { var c = /^\{\{(.+)\}\}$/.exec(n.a.value || ''); var v = c ? get(c[1], ctx) : n.a.value; if (v && v !== 'false') out += render(n.kids, ctx, inst); }
      else if (n.t === 'sc-for') {
        var lm = /^\{\{(.+)\}\}$/.exec(n.a.list || ''); var list = lm ? get(lm[1], ctx) : null; var as = n.a.as || 'item';
        if (list && list.length) for (var j = 0; j < list.length; j++) { var sub = Object.create(ctx); sub[as] = list[j]; out += render(n.kids, sub, inst); }
      } else if (n.t === 'imp') {
        var props = {};
        for (var k in n.a) {
          if (k === 'name') continue;
          var hv = /^\{\{(.+)\}\}$/.exec(n.a[k]);
          props[k.replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); })] = hv ? get(hv[1], ctx) : n.a[k];
        }
        var pid = 'p' + (seq++); propStore[pid] = props; inst.pids.push(pid);
        out += '<dc-import data-dc-name="' + esc(n.a.name) + '" data-dc-props="' + pid + '"></dc-import>';
      }
    }
    return out;
  }

  /* ---------- component instances ---------- */
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (o) {
    var self = this;
    if (typeof o === 'function') o = o(self.state, self.props);
    for (var k in o) self.state[k] = o[k];
    var inst = self.__inst;
    if (!inst || inst.dead) return;
    if (!inst.queued) { inst.queued = true; Promise.resolve().then(function () { inst.queued = false; if (!inst.dead) update(inst); }); }
  };

  var cache = Object.create(null);
  function def(name) {
    if (cache[name]) return cache[name];
    var d = REG[name];
    if (!d) throw new Error('Unknown component ' + name);
    cache[name] = { nodes: parse(d.tpl), C: d.C(DCLogic), defaults: d.defaults || {} };
    return cache[name];
  }

  function create(name, props, host) {
    var d = def(name), p = {};
    for (var k in d.defaults) p[k] = d.defaults[k];
    for (var k2 in props) if (props[k2] !== undefined) p[k2] = props[k2];
    var c = new d.C(p);
    if (!c.state) c.state = {};
    var inst = { id: 'c' + (seq++), name: name, comp: c, host: host, d: d, hids: [], pids: [], hn: 0, dead: false };
    c.__inst = inst; host.__dc = inst;
    return inst;
  }
  function html(inst) {
    inst.hids.forEach(function (h) { delete handlers[h]; });
    inst.pids.forEach(function (p) { delete propStore[p]; });
    inst.hids = []; inst.pids = []; inst.hn = 0;
    var vals = inst.comp.renderVals ? inst.comp.renderVals() : {};
    return render(inst.d.nodes, vals || {}, inst);
  }

  function morph(host, markup, added) {
    var wrap = document.createElement(host.tagName === 'DC-IMPORT' ? 'dc-import' : 'div');
    wrap.innerHTML = markup;
    window.morphdom(host, wrap, {
      childrenOnly: true,
      onBeforeElUpdated: function (from, to) {
        if (from.tagName === 'DC-IMPORT' && from.__dc) {
          var np = propStore[to.getAttribute('data-dc-props')] || {}, inst = from.__dc, changed = false;
          for (var k in np) if (inst.comp.props[k] !== np[k]) { inst.comp.props[k] = np[k]; changed = true; }
          from.setAttribute('data-dc-props', to.getAttribute('data-dc-props'));
          if (changed) update(inst);
          return false;
        }
        if (from === document.activeElement && (from.tagName === 'INPUT' || from.tagName === 'TEXTAREA')) {
          for (var i = 0; i < to.attributes.length; i++) { var a = to.attributes[i]; if (a.name !== 'value') from.setAttribute(a.name, a.value); }
          return false;
        }
        if (from.classList.contains('in') && !to.classList.contains('in') && /(^|\s)(rv|rs-stop|fadein|ts-stop)(\s|$)/.test(from.className)) to.classList.add('in');
        if (from.classList.contains('rs-fp') && from.classList.contains('on')) to.classList.add('on');
        if (!to.hasAttribute('style') && from.hasAttribute('style')) to.setAttribute('style', from.getAttribute('style'));
        return true;
      },
      onNodeAdded: function (node) {
        if (node.nodeType === 1) {
          if (node.tagName === 'DC-IMPORT') added.push(node);
          else if (node.querySelectorAll) Array.prototype.forEach.call(node.querySelectorAll('dc-import'), function (n) { added.push(n); });
        }
        return node;
      },
      onBeforeNodeDiscarded: function (node) { unmountTree(node); return true; }
    });
  }
  function unmountTree(node) {
    if (node.nodeType !== 1) return;
    if (node.__dc) unmount(node.__dc);
    if (node.querySelectorAll) Array.prototype.forEach.call(node.querySelectorAll('dc-import'), function (n) { if (n.__dc) unmount(n.__dc); });
  }
  function unmount(inst) {
    if (inst.dead) return;
    inst.dead = true;
    try { if (inst.comp.componentWillUnmount) inst.comp.componentWillUnmount(); } catch (e) { console.error(e); }
    inst.hids.forEach(function (h) { delete handlers[h]; });
    inst.pids.forEach(function (p) { delete propStore[p]; });
  }
  function mountChildren(list) {
    list.forEach(function (el) {
      if (el.__dc || !el.isConnected) return;
      var props = propStore[el.getAttribute('data-dc-props')] || {};
      mount(el.getAttribute('data-dc-name'), props, el);
    });
  }
  function mount(name, props, host) {
    var inst = create(name, props, host), added = [];
    host.innerHTML = html(inst);
    Array.prototype.forEach.call(host.querySelectorAll('dc-import'), function (n) { added.push(n); });
    mountChildren(added);
    try { if (inst.comp.componentDidMount) inst.comp.componentDidMount(); } catch (e) { console.error(e); }
    return inst;
  }
  function update(inst) {
    var added = [];
    morph(inst.host, html(inst), added);
    mountChildren(added);
    try { if (inst.comp.componentDidUpdate) inst.comp.componentDidUpdate(); } catch (e) { console.error(e); }
  }

  /* ---------- delegated events ---------- */
  function fire(attr, e) {
    var el = e.target && e.target.closest ? e.target.closest('[' + attr + ']') : null;
    if (!el) return;
    var fn = handlers[el.getAttribute(attr)];
    if (fn) fn(e);
  }
  document.addEventListener('click', function (e) { fire('data-on-click', e); });
  document.addEventListener('input', function (e) { fire('data-on-change', e); });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT')) fire('data-on-change', e);
  });

  window.DC = { mount: function (name, props, el) { return mount(name, props || {}, el || document.getElementById('root')); } };
})();
