#!/usr/bin/env bash
# Centralized cleaning script for monorepo
# Automatically discovers all workspaces and cleans specified directories

set -e

# Color definitions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

MODE="${1:-all}"

# Function to get workspace directories
get_workspaces() {
  local workspaces=()
  
  # Parse workspaces from package.json
  if command -v node &> /dev/null; then
    # Using node to parse JSON
    local workspace_patterns=$(node -pe "JSON.parse(require('fs').readFileSync('package.json', 'utf8')).workspaces.join(' ')")
    
    # Expand glob patterns
    for pattern in $workspace_patterns; do
      if [[ "$pattern" == *"/*" ]]; then
        # Handle wildcard patterns like "packages/*"
        local base="${pattern%/*}"
        if [[ -d "$base" ]]; then
          for dir in "$base"/*/ ; do
            if [[ -d "$dir" && -f "${dir}package.json" ]]; then
              workspaces+=("${dir%/}")
            fi
          done
        fi
      else
        # Handle direct patterns like "chrome-extension"
        if [[ -d "$pattern" && -f "${pattern}/package.json" ]]; then
          workspaces+=("$pattern")
        fi
      fi
    done
  fi
  
  printf '%s\n' "${workspaces[@]}"
}

# Function to clean output directories (dist, build, .next, tsbuildinfo)
clean_outputs() {
  echo -e "${BLUE}🧹 Cleaning output directories (dist, build, .next, tsbuildinfo)...${NC}"
  
  # Clean root dist
  if [[ -d "dist" ]]; then
    echo -e "${YELLOW}  → Removing root dist${NC}"
    rm -rf dist
  fi
  
  while IFS= read -r tsbuildinfo; do
    [[ -z "$tsbuildinfo" ]] && continue
    echo -e "${YELLOW}  → Removing ${tsbuildinfo}${NC}"
    rm -f "$tsbuildinfo"
  done < <(find . -name "*.tsbuildinfo" -not -path "*/node_modules/*" -type f)

  # Clean all workspace dist, build, and .next directories
  while IFS= read -r workspace; do
    [[ -z "$workspace" ]] && continue
    
    local cleaned=false
    
    if [[ -d "${workspace}/dist" ]]; then
      echo -e "${YELLOW}  → Removing ${workspace}/dist${NC}"
      rm -rf "${workspace}/dist"
      cleaned=true
    fi
    
    if [[ -d "${workspace}/build" ]]; then
      echo -e "${YELLOW}  → Removing ${workspace}/build${NC}"
      rm -rf "${workspace}/build"
      cleaned=true
    fi
    
    if [[ -d "${workspace}/.next" ]]; then
      echo -e "${YELLOW}  → Removing ${workspace}/.next${NC}"
      rm -rf "${workspace}/.next"
      cleaned=true
    fi
    
    if [[ "$cleaned" == true ]]; then
      echo -e "${GREEN}  ✓ Cleaned ${workspace}${NC}"
    fi
  done < <(get_workspaces)
  
  echo -e "${GREEN}✓ Output directories cleaned${NC}"
}

# Function to clean node_modules
clean_node_modules() {
  echo -e "${BLUE}🧹 Cleaning node_modules...${NC}"
  
  # Clean root node_modules
  if [[ -d "node_modules" ]]; then
    echo -e "${YELLOW}  → Removing root node_modules${NC}"
    rm -rf node_modules
  fi
  
  # Clean all workspace node_modules
  while IFS= read -r workspace; do
    [[ -z "$workspace" ]] && continue
    
    if [[ -d "${workspace}/node_modules" ]]; then
      echo -e "${YELLOW}  → Removing ${workspace}/node_modules${NC}"
      rm -rf "${workspace}/node_modules"
      echo -e "${GREEN}  ✓ Cleaned ${workspace}/node_modules${NC}"
    fi
  done < <(get_workspaces)
  
  echo -e "${GREEN}✓ node_modules cleaned${NC}"
}

# Function to clean turbo cache
clean_turbo() {
  echo -e "${BLUE}🧹 Cleaning Turbo cache (.turbo)...${NC}"
  
  # Clean root .turbo
  if [[ -d ".turbo" ]]; then
    echo -e "${YELLOW}  → Removing root .turbo${NC}"
    rm -rf .turbo
  fi
  
  # Clean all workspace .turbo directories
  while IFS= read -r workspace; do
    [[ -z "$workspace" ]] && continue
    
    if [[ -d "${workspace}/.turbo" ]]; then
      echo -e "${YELLOW}  → Removing ${workspace}/.turbo${NC}"
      rm -rf "${workspace}/.turbo"
      echo -e "${GREEN}  ✓ Cleaned ${workspace}/.turbo${NC}"
    fi
  done < <(get_workspaces)
  
  echo -e "${GREEN}✓ Turbo cache cleaned${NC}"
}

# Main execution
echo -e "${BLUE}=== Monorepo Clean Script ===${NC}"
echo -e "Mode: ${GREEN}${MODE}${NC}"
echo -e "Root: ${GREEN}${ROOT_DIR}${NC}"
echo ""

case "$MODE" in
  bundle)
    clean_outputs
    ;;
  dist|outputs)
    clean_outputs
    ;;
  node_modules)
    clean_node_modules
    ;;
  turbo)
    clean_turbo
    ;;
  all)
    clean_outputs
    echo ""
    clean_turbo
    echo ""
    clean_node_modules
    ;;
  *)
    echo -e "${RED}Error: Unknown mode '${MODE}'${NC}"
    echo -e "Usage: $0 [bundle|dist|outputs|node_modules|turbo|all]"
    exit 1
    ;;
esac

echo ""
echo -e "${GREEN}✅ Clean complete!${NC}"
