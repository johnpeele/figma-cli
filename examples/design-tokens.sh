#!/usr/bin/env bash
# Example: import a full design token set into Figma variables
# Usage: bash examples/design-tokens.sh

set -e

# Spacing scale
echo "→ Spacing tokens…"
figma-cli add-variables --from-json '[
  {"name":"spacing/0","type":"FLOAT","value":0},
  {"name":"spacing/1","type":"FLOAT","value":4},
  {"name":"spacing/2","type":"FLOAT","value":8},
  {"name":"spacing/3","type":"FLOAT","value":12},
  {"name":"spacing/4","type":"FLOAT","value":16},
  {"name":"spacing/5","type":"FLOAT","value":20},
  {"name":"spacing/6","type":"FLOAT","value":24},
  {"name":"spacing/8","type":"FLOAT","value":32},
  {"name":"spacing/10","type":"FLOAT","value":40},
  {"name":"spacing/12","type":"FLOAT","value":48},
  {"name":"spacing/16","type":"FLOAT","value":64},
  {"name":"spacing/20","type":"FLOAT","value":80},
  {"name":"spacing/24","type":"FLOAT","value":96}
]' --collection "Spacing"

# Typography
echo "→ Typography tokens…"
figma-cli add-variables --from-json '[
  {"name":"font-size/xs","type":"FLOAT","value":12},
  {"name":"font-size/sm","type":"FLOAT","value":14},
  {"name":"font-size/base","type":"FLOAT","value":16},
  {"name":"font-size/lg","type":"FLOAT","value":18},
  {"name":"font-size/xl","type":"FLOAT","value":20},
  {"name":"font-size/2xl","type":"FLOAT","value":24},
  {"name":"font-size/3xl","type":"FLOAT","value":30},
  {"name":"font-size/4xl","type":"FLOAT","value":36},
  {"name":"font-size/5xl","type":"FLOAT","value":48},
  {"name":"font-size/6xl","type":"FLOAT","value":60}
]' --collection "Typography"

# Colors
echo "→ Color tokens…"
figma-cli add-variables --from-json '[
  {"name":"color/primary/50","type":"STRING","value":"#EFF6FF"},
  {"name":"color/primary/100","type":"STRING","value":"#DBEAFE"},
  {"name":"color/primary/200","type":"STRING","value":"#BFDBFE"},
  {"name":"color/primary/300","type":"STRING","value":"#93C5FD"},
  {"name":"color/primary/400","type":"STRING","value":"#60A5FA"},
  {"name":"color/primary/500","type":"STRING","value":"#3B82F6"},
  {"name":"color/primary/600","type":"STRING","value":"#2563EB"},
  {"name":"color/primary/700","type":"STRING","value":"#1D4ED8"},
  {"name":"color/primary/800","type":"STRING","value":"#1E40AF"},
  {"name":"color/primary/900","type":"STRING","value":"#1E3A8A"},
  {"name":"color/neutral/50","type":"STRING","value":"#F9FAFB"},
  {"name":"color/neutral/100","type":"STRING","value":"#F3F4F6"},
  {"name":"color/neutral/200","type":"STRING","value":"#E5E7EB"},
  {"name":"color/neutral/500","type":"STRING","value":"#6B7280"},
  {"name":"color/neutral/900","type":"STRING","value":"#111827"},
  {"name":"color/success","type":"STRING","value":"#10B981"},
  {"name":"color/warning","type":"STRING","value":"#F59E0B"},
  {"name":"color/error","type":"STRING","value":"#EF4444"}
]' --collection "Colors"

echo ""
echo "✓ Design tokens imported into Figma!"
figma-cli list-variables
