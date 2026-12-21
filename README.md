# Portfólio · Lucas Costa

Site estático (HTML, CSS e JS), pronto para o Vercel. Não precisa de build.

## Páginas
- `/` início
- `/govmind`, `/rabiscado`, `/trajeton`, `/medtrends`, `/prudent` cases completos
- `/rabiscado-interativo`, `/trajeton-interativo` versões interativas

## Publicar no Vercel pelo GitHub
1. Crie um repositório novo no GitHub (por exemplo `portfolio`) e envie esta pasta inteira para ele.
2. No Vercel, clique em **Add New › Project**, escolha o repositório e clique em **Deploy**.
   - Framework Preset: **Other**. Build Command: vazio. Output Directory: vazio (raiz).
3. Para usar seu domínio: no projeto do Vercel, **Settings › Domains › Add** e siga as instruções de DNS.

Cada `git push` no repositório publica uma nova versão automaticamente.

## Estrutura
- `index.html` e demais `.html`: uma página por rota (`vercel.json` deixa as URLs sem `.html`).
- `dc/`: o motor que monta as telas e os protótipos interativos.
- `assets/`: imagens.
- `site.css`, `rabiscado-story.css`, `trajeton-story.css`: estilos.
