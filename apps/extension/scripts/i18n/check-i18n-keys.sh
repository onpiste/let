#!/bin/bash

# i18n Key Check Script
# Purpose: Use the English messages.json as a baseline to check for missing keys in other language files
# Usage: ./check-i18n-keys.sh

set -e

# Color definitions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
I18N_DIR="$SCRIPT_DIR/packages/i18n/locales"
EN_FILE="$I18N_DIR/en/messages.json"

# Check if jq is available
if ! command -v jq &> /dev/null; then
    echo -e "${RED}Error: jq is not installed${NC}"
    echo -e "${YELLOW}Please install jq: brew install jq (macOS) or apt-get install jq (Linux)${NC}"
    exit 1
fi

# Check if the English file exists
if [[ ! -f "$EN_FILE" ]]; then
    echo -e "${RED}Error: English file not found: $EN_FILE${NC}"
    exit 1
fi

echo -e "${BLUE}=== i18n Key Check Script ===${NC}"
echo -e "Baseline file: ${GREEN}$EN_FILE${NC}"
echo ""

# Extract all keys from the English file
echo -e "${YELLOW}Extracting all keys from the English file...${NC}"
EN_KEYS=$(jq -r 'keys[]' "$EN_FILE" | sort)
EN_KEY_COUNT=$(echo "$EN_KEYS" | wc -l | tr -d ' ')
echo -e "${GREEN}✓ Found $EN_KEY_COUNT keys${NC}"
echo ""

# Check other language files
LANGUAGES=("pt_BR" "zh_CN" "zh_TW" "es" "hi" "ar" "bn" "ru" "ja" "fr")
HAS_MISSING_KEYS=false

for lang in "${LANGUAGES[@]}"; do
    lang_file="$I18N_DIR/$lang/messages.json"
    
    if [[ ! -f "$lang_file" ]]; then
        echo -e "${RED}Warning: Language file not found: $lang_file${NC}"
        echo ""
        continue
    fi
    
    echo -e "${BLUE}Checking language: ${YELLOW}$lang${NC}"
    
    # Extract all keys from this language file
    lang_keys=$(jq -r 'keys[]' "$lang_file" 2>/dev/null | sort)
    lang_key_count=$(echo "$lang_keys" | wc -l | tr -d ' ')
    
    # Find missing keys
    missing_keys=$(comm -23 <(echo "$EN_KEYS") <(echo "$lang_keys"))
    if [[ -z "$missing_keys" ]]; then
        missing_count=0
    else
        missing_count=$(echo "$missing_keys" | wc -l | tr -d ' ')
    fi
    
    if [[ $missing_count -eq 0 ]]; then
        echo -e "${GREEN}✓ $lang: All keys present ($lang_key_count/$EN_KEY_COUNT)${NC}"
    else
        HAS_MISSING_KEYS=true
        echo -e "${RED}✗ $lang: Found $missing_count missing keys ($lang_key_count/$EN_KEY_COUNT)${NC}"
        echo -e "${YELLOW}Missing keys:${NC}"
        echo "$missing_keys" | while read -r key; do
            echo -e "  ${RED}- $key${NC}"
        done
    fi
    echo ""
done

# Summary
echo -e "${BLUE}=== Check Complete ===${NC}"
if [[ "$HAS_MISSING_KEYS" == "true" ]]; then
    echo -e "${RED}Missing keys found, please add translations${NC}"
    exit 1
else
    echo -e "${GREEN}✓ All language files contain complete keys${NC}"
    exit 0
fi

