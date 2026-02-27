# figma-cli

Control Figma Desktop from your terminal. No API key. No MCP. No complex setup.

```
CLI (figma-cli) ←─WebSocket─→ Bridge Server (localhost:9001) ←─WebSocket─→ Figma Plugin UI ←─postMessage─→ Plugin Main Thread (Figma API)
```

---

## Quick Start

### 1. Install dependencies

```bash
cd figma-cli
npm install
npm link   # makes `figma-cli` available globally
```

### 2. Start the bridge server

```bash
figma-cli start
```

### 3. Load the plugin in Figma Desktop

1. Open Figma Desktop
2. Menu → **Plugins → Development → Import plugin from manifest…**
3. Select `figma-cli/plugin/manifest.json`
4. Run **"Figma CLI Bridge"** from your plugins list

The plugin UI will show **Connected** in green when the bridge is live.

### 4. Start using commands

```bash
figma-cli document-info
figma-cli list-pages
figma-cli get-selection
```

---

## Commands

### Introspection
```bash
figma-cli status                    # Check bridge + plugin connection
figma-cli document-info             # Name, page count, node count
figma-cli list-pages                # All pages
figma-cli list-variables            # All variable collections
figma-cli get-selection             # Currently selected nodes
```

### Navigation
```bash
figma-cli switch-page "Mobile"
figma-cli select-all
figma-cli deselect
```

### Creating nodes
```bash
figma-cli create-frame --name "Hero" --width 1440 --height 900 --color "#F5F5F5"
figma-cli create-text "Hello World" --size 48 --color "#1A1A1A"
figma-cli create-component --name "Button/Primary" --width 200 --height 48
```

### Styling
```bash
figma-cli set-fill "#FF3B30"                    # Fill selected nodes
figma-cli set-fill "#0A84FF" --nodes "1:2,1:3"  # Fill specific nodes by ID
figma-cli rename-nodes "Icon/{i}"               # Rename: Icon/1, Icon/2, …
figma-cli rename-nodes "{type}/{name}/{i0}"     # FRAME/Card/0, FRAME/Card/1, …
```

### Variables (the killer feature)
```bash
# Add 1 variable
figma-cli add-variables primary --collection Colors --type COLOR --value "#FF3B30"

# Add many at once
figma-cli add-variables \
  color-primary color-secondary color-tertiary \
  color-success color-warning color-error \
  --collection "Design Tokens" --type COLOR

# From JSON (for scripted bulk import)
figma-cli add-variables --from-json '[
  {"name":"spacing-4","type":"FLOAT","value":4},
  {"name":"spacing-8","type":"FLOAT","value":8},
  {"name":"spacing-16","type":"FLOAT","value":16},
  {"name":"spacing-24","type":"FLOAT","value":24},
  {"name":"spacing-32","type":"FLOAT","value":32}
]' --collection Spacing
```

### Raw JavaScript — full power
```bash
# Execute anything in Figma's Plugin API
figma-cli exec "return figma.currentPage.selection.length"

figma-cli exec "
  figma.currentPage.selection.forEach((n, i) => {
    n.x = i * 120;
    n.y = 0;
  });
  return 'laid out ' + figma.currentPage.selection.length + ' nodes';
"

# The 220-variable problem: solved in one command
figma-cli exec "
  const col = figma.variables.createVariableCollection('Brand Colors');
  const mode = col.defaultModeId;
  for (let i = 1; i <= 220; i++) {
    const v = figma.variables.createVariable('color-' + i, col.id, 'COLOR');
    v.setValueForMode(mode, { r: i/220, g: 0.5, b: 1 - i/220, a: 1 });
  }
  return '220 variables created';
"
```

### Export
```bash
figma-cli export --format PNG --scale 2      # Export selection @2x
figma-cli export --format SVG
figma-cli export --format PDF
```

### Interactive REPL
```bash
figma-cli repl
```
```
figma> figma.currentPage.name
→ "Page 1"

figma> figma.currentPage.selection[0].name
→ "Hero Frame"

figma> figma.currentPage.selection.forEach(n => n.opacity = 0.5)
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `FIGMA_BRIDGE_PORT` | `9001` | Port for the WebSocket bridge |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Your Mac                          │
│                                                      │
│  Terminal                                            │
│  ┌──────────────┐    ws://127.0.0.1:9001             │
│  │  figma-cli   │◄──────────────────────┐            │
│  │  (Node.js)   │                       │            │
│  └──────────────┘              ┌────────┴──────┐     │
│                                │ Bridge Server  │     │
│  Figma Desktop                 │  (Node.js)     │     │
│  ┌─────────────────────┐       └────────┬──────┘     │
│  │  Plugin Main Thread │               │            │
│  │  (Figma API access) │◄──postMsg──┐  │            │
│  │                     │            │  │            │
│  │  Plugin UI (iframe) │────────────┘  │            │
│  │  WebSocket client   │◄──────────────┘            │
│  └─────────────────────┘     ws://127.0.0.1:9001    │
└─────────────────────────────────────────────────────┘
```

**Why a local bridge?** Figma plugin UIs (iframes) can open WebSocket *connections* to localhost but cannot act as servers themselves. The bridge is a tiny Node.js server that routes messages between the CLI and the plugin.

**Security:** The bridge only binds to `127.0.0.1` — never exposed to the network.
