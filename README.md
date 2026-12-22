# luanaa2005.github.io

Portfólio de Luana Carvalho de Almeida, no ar em https://luanaa2005.github.io.

HTML, CSS e JavaScript puros. Sem framework, build, CDN ou rastreador. Publicado pelo GitHub Pages a partir da `main`.

## Rodar

```bash
python3 -m http.server 8000
```

Os testes da física e do pipeline usam o executor do próprio Node:

```bash
node --test
```

## Onde fica cada coisa

| Caminho | O que tem |
|---|---|
| `index.html` | Todo o conteúdo em português e o currículo |
| `css/estilo.css` | Identidade visual em HQ |
| `css/curriculo.css` | Modo recrutador e impressão em A4 |
| `js/nucleo/` | Kalman, drone e pipeline, sem acesso ao DOM |
| `js/` | Interface das demonstrações, idioma e extras |
| `js/textos.js` | Tradução em inglês |
| `testes/` | Testes de `js/nucleo/` |
| `assets/` | Ilustrações originais e fontes |

Ao mudar um texto com `data-t` no HTML, atualize a mesma chave em `js/textos.js`.

As três demonstrações são simulações didáticas, não o código de produção dos laboratórios.

As fontes têm licença SIL OFL 1.1, com créditos em `assets/fonts/LICENCAS.txt`.
