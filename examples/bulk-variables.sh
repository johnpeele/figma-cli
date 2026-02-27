#!/usr/bin/env bash
# Example: add 220 color variables to Figma in one shot
# Usage: bash examples/bulk-variables.sh

set -e

echo "Adding 220 color variables to Figma…"

figma-cli exec "
  const col = figma.variables.createVariableCollection('Brand Colors 220');
  const mode = col.defaultModeId;
  const created = [];

  for (let i = 1; i <= 220; i++) {
    const hue = (i / 220) * 360;
    // Convert HSL(hue, 80%, 50%) to RGB
    const h = hue / 60;
    const c = 0.8;
    const x = c * (1 - Math.abs(h % 2 - 1));
    let r=0, g=0, b=0;
    if (h < 1)      { r=c; g=x; b=0; }
    else if (h < 2) { r=x; g=c; b=0; }
    else if (h < 3) { r=0; g=c; b=x; }
    else if (h < 4) { r=0; g=x; b=c; }
    else if (h < 5) { r=x; g=0; b=c; }
    else            { r=c; g=0; b=x; }
    const m = 0.1;
    const v = figma.variables.createVariable('color-' + String(i).padStart(3,'0'), col.id, 'COLOR');
    v.setValueForMode(mode, { r: r+m, g: g+m, b: b+m, a: 1 });
    created.push(v.name);
  }

  return created.length + ' variables created in collection: ' + col.name;
"

echo "Done!"
