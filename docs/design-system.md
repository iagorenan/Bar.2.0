# MesaOS · sistema visual

O MesaOS organiza operações de salão e atendimento. A interface combina uma navegação estável em azul ardósia com uma área de trabalho clara e um acento teal associado ao serviço. A personalidade vem da precisão dos dados e dos estados de operação; não de ornamentos ou gradientes.

## Fundamentos

| Papel | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| Fundo | `#F7F9FB` | `#121923` | Área de trabalho |
| Texto principal | `#1C2736` | `#E9EEF2` | Títulos e conteúdo |
| Navegação | `#182333` | `#0E141D` | Sidebar |
| Ação principal | `#18736C` | `#3BAD9F` | Ação prioritária e foco |
| Borda | `#DDE3EA` | `#343D4B` | Divisão e contorno de controles |
| Superfície | `#FFFFFF` | `#191F2A` | Cards, menus e diálogos |

As cores ficam em `src/index.css` como canais HSL para permitir utilitários de opacidade do Tailwind. Use os nomes semânticos (`bg-primary`, `text-muted-foreground`, `border-border`) em vez de valores hex em componentes. Cores de estado também têm tokens: `success`, `warning`, `info` e `destructive`. Cor nunca deve ser o único indicador de estado; combine com texto ou ícone.

## Tipografia e ritmo

- **Família:** Inter, com fallback para Segoe UI e fontes de sistema. Não exige download externo.
- **Hierarquia:** títulos em semibold com tracking sutil; interface em 14 px; metadados em 12 px; números operacionais com `tabular-nums` (`num`).
- **Alinhamento:** conteúdo e títulos à esquerda. Alinhe valores numéricos à direita em tabelas financeiras e operacionais.
- **Espaçamento:** use a escala de 4 px do Tailwind. Campos e botões têm 40 px de altura padrão, 36 px compactos e 44 px em ações grandes.
- **Forma:** raio base de 10 px; controles menores usam 6–8 px. Sombras leves ficam reservadas a superfícies elevadas, menus e diálogos.

## Componentes

Os primitivos em `src/components/ui/` são a fonte comum para as páginas. Radix fornece comportamento e acessibilidade para controles compostos; Lucide fornece ícones de traço consistente. Preserve rótulos visíveis, nomes acessíveis e ordem de foco ao compor componentes.

| Elemento | Padrão MesaOS |
| --- | --- |
| Botão | Teal sólido para a ação principal; outline para alternativa; ghost para ações de linha |
| Campo / select | Superfície branca, borda neutra, foco de 2 px; erro com `aria-invalid="true"` |
| Checkbox / rádio | Primitivos Radix com foco visível e indicador selecionado |
| Card | Superfície branca, borda sutil, sombra curta; agrupe por contexto em vez de envolver cada item |
| Tabela | Cabeçalho discreto, linhas com separadores e hover; seleção usa fundo de acento |
| Diálogo | Fundo escurecido com blur leve, largura adaptável e fechamento acessível |
| Badge / alerta | Use variantes semânticas para status e ação necessária |
| Sidebar | Fundo azul ardósia; item ativo com acento e texto de alto contraste |
| Gráficos | Tokens `chart-1` a `chart-5`; mantenha rótulos, legenda e significado além da cor |

Os primitivos existentes também cobrem drawer/sheet, tooltip, dropdown, paginação, toast, skeleton e navegação. Componha os wrappers do Radix e reutilize os tokens acima. Para drawers, mantenha áreas de toque confortáveis em telas estreitas.

## Exemplo

```jsx
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

<Card>
  <CardHeader className="flex-row items-center justify-between">
    <CardTitle>Salão</CardTitle>
    <Badge variant="success">Aberto</Badge>
  </CardHeader>
  <CardContent className="space-y-4">
    <label className="grid gap-2 text-sm font-medium">
      Nome do salão
      <Input placeholder="Ex.: Unidade Centro" />
    </label>
    <Button>Salvar alterações</Button>
  </CardContent>
</Card>
```

## Acessibilidade e tema

- O tema escuro é ativado pela classe `.dark` no ancestral, compatível com `darkMode: ["class"]`.
- Controles têm foco visível de 2 px e offset para não desaparecer sobre a borda.
- Campos com erro devem receber `aria-invalid="true"` e uma mensagem associada via `aria-describedby`.
- Estados desabilitados reduzem ênfase e bloqueiam interação sem remover o elemento do fluxo de leitura.
- Respeite `prefers-reduced-motion`; transições servem ao feedback, não à decoração.
- Em navegação e ícones, forneça texto ou `aria-label`; ícones decorativos devem usar `aria-hidden="true"`.
