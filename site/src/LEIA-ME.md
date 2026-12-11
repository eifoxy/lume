# Cena 3D do site

`scene.src.js` é o código da cena (Three.js). O site usa o arquivo gerado `../scene.bundle.js`, que já inclui só as partes necessárias do Three.js (licença MIT, cerca de 140 KB comprimido).

Para gerar de novo depois de editar a cena:

    npm install three esbuild
    npx esbuild site/src/scene.src.js --bundle --minify --format=iife --target=es2019 --outfile=site/scene.bundle.js

Os modelos GLB ficam em `site/models/` (créditos em `site/models/CREDITOS.md`). A página precisa ser servida por HTTP para carregá-los; se falhar, a cena usa corais simples no lugar. Abra a página com `?debug=1` para ver no console a orientação detectada de cada peixe.

A cena é ilustrativa: usa as mesmas curvas de luz da demonstração e não controla nenhuma luminária.
