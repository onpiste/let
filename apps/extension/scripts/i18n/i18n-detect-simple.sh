#!/bin/bash

# i18n hardcoded string detection script - simplified version
# Usage: ./sh-i18n-detect-simple.sh [path]

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

SCAN_PATH="${1:-.}"

echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo -e "${BLUE}   i18n Hardcoded String Detection Tool v1.0          ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo ""
echo -e "${CYAN}📁 Scan path: ${YELLOW}$SCAN_PATH${NC}"
echo ""

# Detect hardcoded strings in addToast
echo -e "${CYAN}🔍 Scanning for hardcoded strings in addToast()...${NC}"
results=$(find "$SCAN_PATH" -type f \( -name "*.ts" -o -name "*.tsx" \) 2>/dev/null | \
  grep -v node_modules | grep -v dist | grep -v build | grep -v test | \
  xargs grep -n 'addToast("' 2>/dev/null | \
  grep -v 'addToast(t(' || true)

if [[ -z "$results" ]]; then
  echo -e "${GREEN}✅ No hardcoded strings found!${NC}"
  exit 0
fi

count=$(echo "$results" | wc -l | tr -d ' ')
echo -e "${YELLOW}⚠️  Found $count hardcoded strings${NC}"
echo ""

# Display results
echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo -e "${BLUE}   Detected Hardcoded Strings                    ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo ""

idx=1
while IFS= read -r line; do
  file=$(echo "$line" | cut -d: -f1)
  lineno=$(echo "$line" | cut -d: -f2)
  # Extract first parameter of addToast
  msg=$(echo "$line" | sed -E 's/.*addToast\("([^"]+)".*/\1/')

  # Generate i18n key suggestion
  prefix="chat"
  if [[ "$file" =~ options ]]; then
    prefix="options"
  elif [[ "$file" =~ background ]]; then
    prefix="bg"
  fi

  # Generate short key based on message content  
  key_suffix=$(echo "$msg" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]/_/g' | sed 's/__*/_/g' | sed 's/^_//' | sed 's/_$//' | cut -c1-40)
  
  if [[ "$msg" =~ [Ss]uccess ]]; then
    key="${prefix}_${key_suffix}_success"
  elif [[ "$msg" =~ [Ff]ail|[Ee]rror ]]; then
    key="${prefix}_${key_suffix}_error"
  else
    key="${prefix}_${key_suffix}"
  fi

  echo -e "${YELLOW}[$idx]${NC} ${GREEN}$(basename "$file"):$lineno${NC}"
  echo -e "    Original: ${CYAN}\"$msg\"${NC}"
  echo -e "    Suggested: ${BLUE}$key${NC}"
  echo ""

  idx=$((idx + 1))
done <<< "$results"

# Fix suggestions
echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo -e "${BLUE}   Fix Steps                                 ${NC}"
echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo ""
echo -e "${CYAN}1️⃣  Add import (if missing):${NC}"
echo -e "   ${GREEN}import { t } from '@runlet/extension-i18n';${NC}"
echo ""
echo -e "${CYAN}2️⃣  Replace hardcoded strings:${NC}"
echo -e "   ${RED}addToast(\"message\", \"type\")${NC}"
echo -e "   ${GREEN}addToast(t(\"key_name\"), \"type\")${NC}"
echo ""
echo -e "${CYAN}3️⃣  Add translations to packages/i18n/locales/*/messages.json${NC}"
echo -e "   Supported languages: ar, bn, en, es, fr, hi, ja, pt_BR, ru, zh_CN, zh_TW"
echo ""
echo -e "${CYAN}4️⃣  Run verification:${NC}"
echo -e "   ${GREEN}./sh-check-i18n-keys.sh${NC}"
echo ""

echo -e "${BLUE}═══════════════════════════════════════════${NC}"
echo -e "${GREEN}✨ Tip: Use Claude Code's i18n-auto-detector skill for automated fixes${NC}"
echo -e "${BLUE}═══════════════════════════════════════════${NC}"
