#!/bin/bash

# i18n Auto-Fix Script
# Function: Automatically detect hardcoded strings in code, generate i18n keys, translate and update code
# Usage: ./sh-i18n-auto-fix.sh [directory]

set -e

# Color definitions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
I18N_DIR="$SCRIPT_DIR/packages/i18n/locales"
SCAN_DIR="${1:-$SCRIPT_DIR}"
TEMP_DIR="/tmp/i18n-auto-fix-$$"
LOCALES=("ar" "bn" "en" "es" "fr" "hi" "ja" "pt_BR" "ru" "zh_CN" "zh_TW")

# Create temporary directory
mkdir -p "$TEMP_DIR"

# Cleanup function
cleanup() {
  rm -rf "$TEMP_DIR"
}
trap cleanup EXIT

echo -e "${BLUE}╔════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║      i18n Auto-Fix Script v1.0                ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════╝${NC}"
echo ""

# Check dependencies
check_dependencies() {
  local missing_deps=()

  if ! command -v jq &> /dev/null; then
    missing_deps+=("jq")
  fi

  if ! command -v rg &> /dev/null && ! command -v grep &> /dev/null; then
    missing_deps+=("ripgrep or grep")
  fi

  if [ ${#missing_deps[@]} -gt 0 ]; then
    echo -e "${RED}Error: Missing dependencies: ${missing_deps[*]}${NC}"
    echo -e "${YELLOW}Please install: brew install ${missing_deps[*]}${NC}"
    exit 1
  fi
}

# Use ripgrep or grep for efficient scanning
scan_hardcoded_strings() {
  local scan_path=$1
  local output_file=$2

  echo -e "${CYAN}🔍 Scanning hardcoded strings...${NC}"
  echo -e "${YELLOW}Scan path: $scan_path${NC}"

  # Prefer ripgrep (faster)
  if command -v rg &> /dev/null; then
    echo -e "${GREEN}Using ripgrep for fast scanning...${NC}"

    # Pattern 1: addToast with hardcoded strings
    rg --type typescript --type-add 'typescript:*.{ts,tsx}' \
       'addToast\s*\(\s*["\047]([^"\047]+)["\047]' \
       --no-heading --line-number \
       -g '!node_modules' -g '!dist' -g '!build' -g '!*.test.*' \
       "$scan_path" 2>/dev/null > "${output_file}.addtoast" || true

    # Pattern 2: alert/confirm with hardcoded strings
    rg --type typescript --type-add 'typescript:*.{ts,tsx}' \
       '(?:alert|confirm)\s*\(\s*["\047]([^"\047]+)["\047]' \
       --no-heading --line-number \
       -g '!node_modules' -g '!dist' -g '!build' -g '!*.test.*' \
       "$scan_path" 2>/dev/null > "${output_file}.alert" || true

    # Pattern 3: JSX text content (simple capitalized text)
    rg --type typescript --type-add 'typescript:*.{ts,tsx}' \
       '>\s*([A-Z][a-zA-Z\s]{10,})\s*<' \
       --no-heading --line-number \
       -g '!node_modules' -g '!dist' -g '!build' -g '!*.test.*' \
       "$scan_path" 2>/dev/null > "${output_file}.jsx" || true

    # Merge results
    cat "${output_file}.addtoast" "${output_file}.alert" "${output_file}.jsx" 2>/dev/null | \
      grep -v 't(' | \
      sort -u > "$output_file" || true

    rm -f "${output_file}.addtoast" "${output_file}.alert" "${output_file}.jsx"
  else
    echo -e "${YELLOW}Using grep for scanning (ripgrep would be faster)...${NC}"
    if [[ -f "$scan_path" ]]; then
      # Single file
      # Find addToast and exclude those already using t()
      grep -n 'addToast(' "$scan_path" 2>/dev/null | \
        grep -v 'addToast(t(' | \
        grep 'addToast("' > "$output_file" || true
    else
      # Directory
      find "$scan_path" -type f \( -name "*.ts" -o -name "*.tsx" \) | \
        grep -v node_modules | grep -v dist | grep -v build | grep -v test | \
        xargs grep -n 'addToast(' 2>/dev/null | \
        grep -v 'addToast(t(' | \
        grep 'addToast("' > "$output_file" || true
    fi
  fi

  local count=$(wc -l < "$output_file" | tr -d ' ')
  echo -e "${GREEN}✓ Found $count possible hardcoded strings${NC}"
  echo ""
}

# Parse scan results
parse_scan_results() {
  local scan_file=$1
  local parsed_file=$2

  echo -e "${CYAN}📝 Parsing scan results...${NC}"

  # Ensure directory exists
  mkdir -p "$(dirname "$parsed_file")"

  # Check if scan file exists and is not empty
  if [[ ! -f "$scan_file" ]] || [[ ! -s "$scan_file" ]]; then
    echo -e "${YELLOW}Scan file is empty or does not exist${NC}"
    touch "$parsed_file"
    return
  fi

  # Extract filename, line number and string
  while IFS= read -r line; do
    # Format: file.tsx:123:  addToast("message", "type")
    file=$(echo "$line" | cut -d: -f1)
    lineno=$(echo "$line" | cut -d: -f2)
    content=$(echo "$line" | cut -d: -f3-)

    # Extract string content (match first parameter of addToast)
    string=$(echo "$content" | sed -E 's/.*addToast\("([^"]+)".*/\1/')

    # Skip empty strings and strings that are too short
    if [[ -z "$string" ]] || [[ ${#string} -lt 5 ]]; then
      continue
    fi

    # Skip strings that obviously don't need translation
    if [[ "$string" =~ ^[a-z_-]+$ ]] || \
       [[ "$string" =~ ^https?:// ]] || \
       [[ "$string" =~ ^[./] ]] || \
       [[ "$string" =~ ^[A-Z_]+$ ]]; then
      continue
    fi

    echo "$file|$lineno|$string" >> "$parsed_file"
  done < "$scan_file"

  # Ensure file exists
  touch "$parsed_file" 2>/dev/null || true
  local count=0
  if [[ -f "$parsed_file" ]]; then
    count=$(wc -l < "$parsed_file" 2>/dev/null | tr -d ' ')
  fi
  echo -e "${GREEN}✓ Parsed $count strings that need processing${NC}"
  echo ""
}

# Generate i18n key
generate_i18n_key() {
  local file=$1
  local string=$2

  # Determine prefix based on file path
  local prefix="common"
  if [[ "$file" =~ side-panel ]]; then
    prefix="chat"
  elif [[ "$file" =~ options ]]; then
    prefix="options"
  elif [[ "$file" =~ background ]]; then
    prefix="bg"
  fi

  # Determine category and state based on string content
  local category="message"
  local state=""

  if [[ "$string" =~ [Ss]uccess ]]; then
    state="success"
  elif [[ "$string" =~ [Ff]ail|[Ee]rror ]]; then
    state="fail"
  elif [[ "$string" =~ [Ww]arning ]]; then
    state="warning"
  fi

  # Generate short description from string
  local desc=$(echo "$string" | \
    tr '[:upper:]' '[:lower:]' | \
    sed 's/[^a-z0-9]/_/g' | \
    sed 's/__*/_/g' | \
    sed 's/^_//' | \
    sed 's/_$//' | \
    cut -c1-30)

  # Combine key
  local key="${prefix}_${desc}"
  if [[ -n "$state" ]]; then
    key="${key}_${state}"
  fi

  echo "$key"
}

# Show detection results summary
show_summary() {
  local parsed_file=$1

  if [[ ! -f "$parsed_file" ]] || [[ ! -s "$parsed_file" ]]; then
    echo -e "${GREEN}✓ No hardcoded strings found that need processing${NC}"
    exit 0
  fi

  echo -e "${BLUE}╔════════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║           Detected Hardcoded Strings           ║${NC}"
  echo -e "${BLUE}╚════════════════════════════════════════════════╝${NC}"
  echo ""

  local count=0
  while IFS='|' read -r file lineno string; do
    count=$((count + 1))
    key=$(generate_i18n_key "$file" "$string")

    echo -e "${YELLOW}[$count]${NC} ${CYAN}$(basename "$file"):$lineno${NC}"
    echo -e "    String: ${GREEN}\"$string\"${NC}"
    echo -e "    Suggested key: ${BLUE}$key${NC}"
    echo ""

    # Save to temporary file for subsequent processing
    echo "$file|$lineno|$string|$key" >> "$TEMP_DIR/final_list.txt"

  done < "$parsed_file"

  echo -e "${YELLOW}Total: $count hardcoded strings${NC}"
  echo ""
}

# Generate fix suggestions
generate_fix_suggestions() {
  local final_list="$TEMP_DIR/final_list.txt"

  if [[ ! -f "$final_list" ]]; then
    return
  fi

  echo -e "${BLUE}╔════════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║               Fix Suggestions               ║${NC}"
  echo -e "${BLUE}╚════════════════════════════════════════════════╝${NC}"
  echo ""

  echo -e "${CYAN}1. Add i18n import (if missing):${NC}"
  echo -e '   ${GREEN}import { t } from "@runlet/extension-i18n";${NC}'
  echo ""

  echo -e "${CYAN}2. Add the following keys to packages/i18n/locales/en/messages.json:${NC}"
  echo -e '   ${YELLOW}{'

  while IFS='|' read -r file lineno string key; do
    # JSON escape
    escaped_string=$(echo "$string" | sed 's/"/\\"/g')
    echo "     \"$key\": {"
    echo "       \"message\": \"$escaped_string\""
    echo "     },"
  done < "$final_list"

  echo -e '   }${NC}'
  echo ""

  echo -e "${CYAN}3. Replace hardcoded strings in code:${NC}"
  while IFS='|' read -r file lineno string key; do
    echo -e "   ${YELLOW}$file:$lineno${NC}"
    echo -e "   ${RED}   - \"$string\"${NC}"
    echo -e "   ${GREEN}   + t(\"$key\")${NC}"
    echo ""
  done < "$final_list"

  echo -e "${CYAN}4. Translate to other languages (using AI or manual translation):${NC}"
  echo "   Need to translate to: ${LOCALES[*]}"
  echo ""

  echo -e "${CYAN}5. Run verification:${NC}"
  echo -e "   ${GREEN}./sh-check-i18n-keys.sh${NC}"
  echo ""
}

# Main function
main() {
  check_dependencies

  local scan_file="$TEMP_DIR/scan_results.txt"
  local parsed_file="$TEMP_DIR/parsed_results.txt"

  # Step 1: Scan
  scan_hardcoded_strings "$SCAN_DIR" "$scan_file"

  # Step 2: Parse
  parse_scan_results "$scan_file" "$parsed_file"

  # Step 3: Show summary
  show_summary "$parsed_file"

  # Step 4: Generate fix suggestions
  generate_fix_suggestions

  echo -e "${BLUE}╔════════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║                  Complete                   ║${NC}"
  echo -e "${BLUE}╚════════════════════════════════════════════════╝${NC}"
  echo ""
  echo -e "${YELLOW}Note: This script only detects and suggests, actual fixes need to be completed manually or with AI assistance${NC}"
  echo -e "${YELLOW}For advanced automation features, use Claude Code's i18n-auto-detector skill${NC}"
}

# Execute main function
main
