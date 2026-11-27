#!/bin/bash

# Code analysis script
# Functions:
# 1. Find code files over 500 lines (ignore gitignore)
# 2. Find empty folders
# 3. Find empty files
# 4. Search and list all Markdown files
# 5. Provide deletion options

set -e

# Color definitions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
MIN_LINES=500
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$SCRIPT_DIR"

echo -e "${BLUE}=== Code Analysis Script ===${NC}"
echo -e "Project root directory: ${GREEN}$PROJECT_ROOT${NC}"
echo -e "Minimum line threshold: ${GREEN}$MIN_LINES${NC}"
echo ""

# Check if in git repository
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo -e "${RED}Error: Current directory is not a git repository${NC}"
    exit 1
fi

# Temporary files
LARGE_FILES_TEMP="/tmp/large_files_$$"
EMPTY_DIRS_TEMP="/tmp/empty_dirs_$$"
EMPTY_FILES_TEMP="/tmp/empty_files_$$"
MARKDOWN_FILES_TEMP="/tmp/markdown_files_$$"

# Cleanup function
cleanup() {
    rm -f "$LARGE_FILES_TEMP" "$EMPTY_DIRS_TEMP" "$EMPTY_FILES_TEMP" "$MARKDOWN_FILES_TEMP"
}
trap cleanup EXIT

echo -e "${YELLOW}1. Finding code files over $MIN_LINES lines...${NC}"

# Find code files over specified line count (ignore gitignore)
# Supported code file extensions
CODE_EXTENSIONS="ts tsx js jsx py java cpp c h hpp cs php rb go rs swift kt scala clj hs ml fs vb sql sh bash zsh fish ps1 bat cmd m mm r R m4 asm s S"

large_files_count=0

# Use git ls-files to get all tracked files, then filter code files
while IFS= read -r file; do
    # Check if file exists
    if [[ ! -f "$file" ]]; then
        continue
    fi
    
    # Check if it's a code file
    is_code_file=false
    for ext in $CODE_EXTENSIONS; do
        if [[ "$file" == *".$ext" ]]; then
            is_code_file=true
            break
        fi
    done
    
    if [[ "$is_code_file" == false ]]; then
        continue
    fi
    
    # Check if file is ignored by gitignore（Double check）
    if git check-ignore "$file" >/dev/null 2>&1; then
        continue
    fi
    
    lines=$(wc -l < "$file" 2>/dev/null || echo "0")
    if [[ $lines -gt $MIN_LINES ]]; then
        echo "$file:$lines" >> "$LARGE_FILES_TEMP"
        ((large_files_count++))
    fi
done < <(git ls-files)

# Display large files
if [[ -f "$LARGE_FILES_TEMP" && -s "$LARGE_FILES_TEMP" ]]; then
    echo -e "${RED}Found files over $MIN_LINES lines:${NC}"
    sort -t: -k2 -nr "$LARGE_FILES_TEMP" | while IFS=: read -r file lines; do
        echo -e "  ${YELLOW}$file${NC} - ${RED}$lines${NC} lines"
    done
else
    echo -e "${GREEN}✓ No files found over $MIN_LINES lines${NC}"
fi

echo ""

echo -e "${YELLOW}2. Finding empty folders...${NC}"

# Find empty folders (ignore gitignore)
find "$PROJECT_ROOT" -type d -empty 2>/dev/null | grep -v "^$PROJECT_ROOT$" | while read -r dir; do
    # Exclude .git directory
    if [[ "$dir" =~ \.git ]]; then
        continue
    fi
    
    # Check if directory is ignored by gitignore
    if git check-ignore "$dir" >/dev/null 2>&1; then
        continue
    fi
    echo "$dir" >> "$EMPTY_DIRS_TEMP"
done

if [[ -f "$EMPTY_DIRS_TEMP" && -s "$EMPTY_DIRS_TEMP" ]]; then
    echo -e "${RED}Found empty folders:${NC}"
    while read -r dir; do
        echo -e "  ${YELLOW}$dir${NC}"
    done < "$EMPTY_DIRS_TEMP"
else
    echo -e "${GREEN}✓ No empty folders found${NC}"
fi

echo ""

echo -e "${YELLOW}3. Finding empty files...${NC}"

# Find empty files (ignore gitignore)
find "$PROJECT_ROOT" -type f -empty 2>/dev/null | while read -r file; do
    # Check if file is ignored by gitignore
    if git check-ignore "$file" >/dev/null 2>&1; then
        continue
    fi
    
    # Exclude some common build directories (even if they're not in gitignore)
    if [[ "$file" =~ (node_modules|dist|build|\.git|\.vscode|\.idea) ]]; then
        continue
    fi
    
    echo "$file" >> "$EMPTY_FILES_TEMP"
done

if [[ -f "$EMPTY_FILES_TEMP" && -s "$EMPTY_FILES_TEMP" ]]; then
    echo -e "${RED}Found empty files:${NC}"
    while read -r file; do
        echo -e "  ${YELLOW}$file${NC}"
    done < "$EMPTY_FILES_TEMP"
else
    echo -e "${GREEN}✓ No empty files found${NC}"
fi

echo ""

echo -e "${YELLOW}4. Search and list all Markdown files...${NC}"

# Search all Markdown files (ignore gitignore)
markdown_count=0

# Use git ls-files to get all tracked files, then filter Markdown files
while IFS= read -r file; do
    # Check if file exists
    if [[ ! -f "$file" ]]; then
        continue
    fi
    
    # Check if it's a Markdown file
    if [[ "$file" == *.md ]] || [[ "$file" == *.markdown ]]; then
        # Check if file is ignored by gitignore (double check)
        if git check-ignore "$file" >/dev/null 2>&1; then
            continue
        fi
        
        # Get file size and line count
        file_size=$(du -h "$file" | cut -f1)
        lines=$(wc -l < "$file" 2>/dev/null || echo "0")
        
        # Get file modification time
        mod_time=$(stat -f "%Sm" -t "%Y-%m-%d %H:%M" "$file" 2>/dev/null || stat -c "%y" "$file" 2>/dev/null | cut -d' ' -f1-2)
        
        echo "$file:$lines:$file_size:$mod_time" >> "$MARKDOWN_FILES_TEMP"
        ((markdown_count++))
    fi
done < <(git ls-files)

# Display Markdown file list
if [[ -f "$MARKDOWN_FILES_TEMP" && -s "$MARKDOWN_FILES_TEMP" ]]; then
    echo -e "${GREEN}Found $markdown_count Markdown files:${NC}"
    echo ""
    echo -e "${BLUE}Filename${NC} | ${BLUE}Lines${NC} | ${BLUE}Size${NC} | ${BLUE}Modified${NC}"
    echo "----------------------------------------"
    
    # Sort by filename for display
    sort "$MARKDOWN_FILES_TEMP" | while IFS=: read -r file lines size mod_time; do
        # Calculate relative path
        rel_path="${file#$PROJECT_ROOT/}"
        echo -e "${YELLOW}$rel_path${NC} | ${GREEN}$lines${NC} | ${BLUE}$size${NC} | ${NC}$mod_time"
    done
    
    echo ""
    echo -e "${BLUE}Markdown file statistics:${NC}"
    
    # Calculate total lines and total size
    total_lines=0
    while IFS=: read -r file lines size mod_time; do
        total_lines=$((total_lines + lines))
    done < "$MARKDOWN_FILES_TEMP"
    
    echo -e "  Total files: ${GREEN}$markdown_count${NC}"
    echo -e "  Total lines: ${GREEN}$total_lines${NC}"
    
    # Show the largest few files
    echo ""
    echo -e "${BLUE}Largest Markdown files (by lines):${NC}"
    sort -t: -k2 -nr "$MARKDOWN_FILES_TEMP" | head -5 | while IFS=: read -r file lines size mod_time; do
        rel_path="${file#$PROJECT_ROOT/}"
        echo -e "  ${YELLOW}$rel_path${NC} - ${RED}$lines${NC} lines (${BLUE}$size${NC})"
    done
    
else
    echo -e "${GREEN}✓ No Markdown files found${NC}"
fi

echo ""
# Deletion options
if [[ -f "$EMPTY_DIRS_TEMP" && -s "$EMPTY_DIRS_TEMP" ]] || [[ -f "$EMPTY_FILES_TEMP" && -s "$EMPTY_FILES_TEMP" ]]; then
    echo -e "${YELLOW}5. Deletion options${NC}"
    echo ""
    
    # Delete empty folders
    if [[ -f "$EMPTY_DIRS_TEMP" && -s "$EMPTY_DIRS_TEMP" ]]; then
        echo -e "${BLUE}Delete empty folders? (y/N):${NC}"
        read -r response
        if [[ "$response" =~ ^[Yy]$ ]]; then
            echo -e "${GREEN}Deleting empty folders...${NC}"
            while read -r dir; do
                if [[ -d "$dir" ]]; then
                    echo "  Deleting: $dir"
                    rmdir "$dir" 2>/dev/null || echo "  Warning: Cannot delete $dir"
                fi
            done < "$EMPTY_DIRS_TEMP"
            echo -e "${GREEN}✓ Empty folders deletion completed${NC}"
        fi
    fi
    
    echo ""
    
    # Delete empty files
    if [[ -f "$EMPTY_FILES_TEMP" && -s "$EMPTY_FILES_TEMP" ]]; then
        echo -e "${BLUE}Delete empty files? (y/N):${NC}"
        read -r response
        if [[ "$response" =~ ^[Yy]$ ]]; then
            echo -e "${GREEN}Deleting empty files...${NC}"
            while read -r file; do
                if [[ -f "$file" ]]; then
                    echo "  Deleting: $file"
                    rm "$file" 2>/dev/null || echo "  Warning: Cannot delete $file"
                fi
            done < "$EMPTY_FILES_TEMP"
            echo -e "${GREEN}✓ Empty files deletion completed${NC}"
        fi
    fi
fi

echo ""
echo -e "${GREEN}=== Analysis Complete ===${NC}"

# Statistics
echo ""
echo -e "${BLUE}Statistics:${NC}"
if [[ -f "$LARGE_FILES_TEMP" && -s "$LARGE_FILES_TEMP" ]]; then
    large_count=$(wc -l < "$LARGE_FILES_TEMP")
    echo -e "  Files over $MIN_LINES lines: ${RED}$large_count${NC}"
else
    echo -e "  Files over $MIN_LINES lines: ${GREEN}0${NC}"
fi

if [[ -f "$EMPTY_DIRS_TEMP" && -s "$EMPTY_DIRS_TEMP" ]]; then
    empty_dirs_count=$(wc -l < "$EMPTY_DIRS_TEMP")
    echo -e "  Empty folders: ${RED}$empty_dirs_count${NC}"
else
    echo -e "  Empty folders: ${GREEN}0${NC}"
fi

if [[ -f "$EMPTY_FILES_TEMP" && -s "$EMPTY_FILES_TEMP" ]]; then
    empty_files_count=$(wc -l < "$EMPTY_FILES_TEMP")
    echo -e "  Empty files: ${RED}$empty_files_count${NC}"
else
    echo -e "  Empty files: ${GREEN}0${NC}"
fi

if [[ -f "$MARKDOWN_FILES_TEMP" && -s "$MARKDOWN_FILES_TEMP" ]]; then
    markdown_files_count=$(wc -l < "$MARKDOWN_FILES_TEMP")
    echo -e "  Markdown files: ${GREEN}$markdown_files_count${NC}"
else
    echo -e "  Markdown files: ${GREEN}0${NC}"
fi
