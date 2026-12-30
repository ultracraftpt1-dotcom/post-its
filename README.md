# Post-its

Pastas de post-its que se podem ligar entre si. Tudo fica guardado no navegador (IndexedDB).

- `npm install` e `npm run dev`: desenvolver
- `npm test`: testes
- `npm run build`: gera `docs/index.html`, um único ficheiro que abre sem servidor

Para instalar no telemóvel, abrir no Safari o endereço do GitHub Pages (publica a pasta `docs` do ramo `main`) e usar Partilhar > Adicionar ao ecrã principal.

Para Windows, a pasta `src-tauri` tem uma janela própria (Tauri) que mostra a mesma versão publicada, por isso atualiza-se sozinha. O instalador é construído e experimentado num Windows pelo GitHub (separador Actions, "App de Windows", Run workflow), de onde se descarrega. As notas de cada aparelho são independentes: para as passar, exportar e importar uma cópia.

| Ação | Como |
|---|---|
| Criar pasta | Botão + no ecrã inicial |
| Mudar nome ou cor, apagar pasta | Três pontos junto à pasta |
| Criar | Duplo clique no vazio, ou o botão + |
| Editar | Duplo clique na nota; Esc termina |
| Ligar | Puxar de um ponto na borda até outra nota, ou até ao vazio para criar uma já ligada |
| Juntar ou retirar imagens | Selecionar a nota e tocar no botão da imagem, ou no × da imagem |
| Mudar a cor, a forma ou os cantos | Selecionar a nota e escolher por baixo dela |
| Mudar o tamanho | Puxar um dos cantos da nota ou da imagem; duplo clique repõe |
| Negrito, itálico, sublinhado, tracejado, riscado | Selecionar o texto e usar a barra (ou Ctrl+B, I, U) |
| Imagens, tabelas e áudios | Botão Juntar (soltos no quadro) ou a barra da nota; também se pode colar ou largar ficheiros |
| Etiquetas | Botão da etiqueta na barra da nota; clicar numa muda o texto ou a cor; arrastar põe-na em qualquer sítio da nota e, largada fora da borda, alinha-se no canto mais perto. A lupa também as procura |
| Tabelas | Duplo clique para escrever; Tab e Enter avançam; aceita colar do Excel |
| Cor e traço de uma ligação | Clicar na ligação |
| Encontrar um post-it | Lupa ou Ctrl+F |
| Apagar | Selecionar nota ou linha e Delete |
| Selecionar várias | Shift + arrastar |
| Anular / refazer | Ctrl+Z / Ctrl+Shift+Z |
