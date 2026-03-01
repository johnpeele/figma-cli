/**
 * Figma CLI Bridge — Plugin Main Thread
 * Receives commands from the UI (which talks to the bridge server)
 * and executes them using the Figma Plugin API.
 */

figma.showUI(__html__, { width: 320, height: 400, title: 'Figma CLI Bridge' });

figma.ui.onmessage = async (msg) => {
  if (msg.type !== 'exec') return;

  const { id, command, args } = msg;

  try {
    let result;

    switch (command) {
      // ── RAW JS EVAL ──────────────────────────────────────────────────────
      case 'eval': {
        // Execute arbitrary JS in plugin context.
        // The eval fn has access to `figma` and `args`.
        const fn = new Function('figma', 'args', args.code);
        result = await fn(figma, args);
        break;
      }

      // ── VARIABLES ────────────────────────────────────────────────────────
      case 'add-variables': {
        const collection = figma.variables.getLocalVariableCollections()
          .find(c => c.name === args.collection)
          || figma.variables.createVariableCollection(args.collection || 'CLI Variables');

        const modeId = collection.defaultModeId;
        const created = [];

        for (const varDef of args.variables) {
          const v = figma.variables.createVariable(
            varDef.name,
            collection.id,
            varDef.type || 'STRING'
          );
          if (varDef.value !== undefined) {
            v.setValueForMode(modeId, varDef.value);
          }
          created.push({ id: v.id, name: v.name });
        }
        result = { created: created.length, variables: created };
        break;
      }

      case 'list-variables': {
        const collections = figma.variables.getLocalVariableCollections();
        result = collections.map(c => ({
          collection: c.name,
          variables: figma.variables.getLocalVariables().filter(v => v.variableCollectionId === c.id).map(v => ({
            id: v.id,
            name: v.name,
            type: v.resolvedType,
          }))
        }));
        break;
      }

      // ── FRAMES / NODES ───────────────────────────────────────────────────
      case 'create-frame': {
        const frame = figma.createFrame();
        frame.name = args.name || 'Frame';
        frame.x = args.x != null ? args.x : 0;
        frame.y = args.y != null ? args.y : 0;
        frame.resize(args.width || 400, args.height || 300);
        if (args.color) {
          const { r, g, b, a } = args.color;
          frame.fills = [{ type: 'SOLID', color: { r, g, b }, opacity: a != null ? a : 1 }];
        }
        figma.currentPage.appendChild(frame);
        figma.viewport.scrollAndZoomIntoView([frame]);
        result = { id: frame.id, name: frame.name };
        break;
      }

      case 'create-text': {
        await figma.loadFontAsync({ family: args.fontFamily || 'Inter', style: args.fontStyle || 'Regular' });
        const text = figma.createText();
        text.characters = args.content || 'Hello';
        text.x = args.x != null ? args.x : 0;
        text.y = args.y != null ? args.y : 0;
        if (args.size) text.fontSize = args.size;
        if (args.color) {
          const { r, g, b } = args.color;
          text.fills = [{ type: 'SOLID', color: { r, g, b } }];
        }
        figma.currentPage.appendChild(text);
        result = { id: text.id, name: text.name };
        break;
      }

      case 'create-component': {
        const frame = figma.createFrame();
        frame.name = args.name || 'Component';
        frame.resize(args.width || 200, args.height || 100);
        const component = figma.createComponentFromNode(frame);
        figma.currentPage.appendChild(component);
        result = { id: component.id, name: component.name };
        break;
      }

      // ── SELECTION ────────────────────────────────────────────────────────
      case 'get-selection': {
        result = figma.currentPage.selection.map(n => ({
          id: n.id,
          name: n.name,
          type: n.type,
          x: 'x' in n ? n.x : null,
          y: 'y' in n ? n.y : null,
          width: 'width' in n ? n.width : null,
          height: 'height' in n ? n.height : null,
        }));
        break;
      }

      case 'select-all': {
        figma.currentPage.selection = figma.currentPage.children;
        result = { selected: figma.currentPage.selection.length };
        break;
      }

      case 'deselect': {
        figma.currentPage.selection = [];
        result = { selected: 0 };
        break;
      }

      // ── FILLS / STYLES ───────────────────────────────────────────────────
      case 'set-fill': {
        const nodes = args.nodeIds
          ? args.nodeIds.map(id => figma.getNodeById(id)).filter(Boolean)
          : figma.currentPage.selection;

        if (nodes.length === 0) throw new Error('No nodes selected');

        const { r, g, b, a } = args.color;
        const fill = { type: 'SOLID', color: { r, g, b }, opacity: a != null ? a : 1 };

        for (const node of nodes) {
          if ('fills' in node) node.fills = [fill];
        }
        result = { updated: nodes.map(n => n.id) };
        break;
      }

      case 'rename-nodes': {
        const nodes = figma.currentPage.selection;
        if (nodes.length === 0) throw new Error('No nodes selected');

        const template = args.template || '{name}';
        nodes.forEach((node, i) => {
          node.name = template
            .replace('{i}', i + 1)
            .replace('{i0}', i)
            .replace('{name}', node.name)
            .replace('{type}', node.type);
        });
        result = { renamed: nodes.length };
        break;
      }

      // ── PAGES ────────────────────────────────────────────────────────────
      case 'list-pages': {
        result = figma.root.children.map(p => ({ id: p.id, name: p.name }));
        break;
      }

      case 'switch-page': {
        const page = figma.root.children.find(p =>
          p.name === args.name || p.id === args.id
        );
        if (!page) throw new Error(`Page not found: ${args.name || args.id}`);
        figma.currentPage = page;
        result = { page: page.name };
        break;
      }

      // ── EXPORT ───────────────────────────────────────────────────────────
      case 'export': {
        const nodes = args.nodeIds
          ? args.nodeIds.map(id => figma.getNodeById(id)).filter(Boolean)
          : figma.currentPage.selection;

        if (nodes.length === 0) throw new Error('No nodes to export');

        const exports = [];
        for (const node of nodes) {
          const settings = {
            format: (args.format || 'PNG').toUpperCase(),
            constraint: { type: 'SCALE', value: args.scale || 1 },
          };
          const bytes = await node.exportAsync(settings);
          exports.push({ id: node.id, name: node.name, bytes: Array.from(bytes) });
        }
        result = { exports };
        break;
      }

      // ── INFO ─────────────────────────────────────────────────────────────
      case 'document-info': {
        result = {
          name: figma.root.name,
          pages: figma.root.children.length,
          currentPage: figma.currentPage.name,
          nodeCount: figma.currentPage.children.length,
        };
        break;
      }

      default:
        throw new Error(`Unknown command: ${command}`);
    }

    figma.ui.postMessage({ id, result });

  } catch (err) {
    figma.ui.postMessage({ id, error: err.message });
  }
};
