#!/bin/bash

# Find empty files and folders based on .gitignore rules
# Usage: ./sh-clean-empty.sh (no parameters needed, uses current directory)

set -euo pipefail

# Temporary variables to store results
empty_files=""
empty_dirs=""

# Check if we're in a git repository
if git rev-parse --git-dir > /dev/null 2>&1; then
  echo "Scanning git repository for empty files and folders (respecting .gitignore)..."

  # Find empty files
  # Get all files not ignored by git (both tracked and untracked)
  empty_files=$({
    git ls-files
    git ls-files --others --exclude-standard
  } | sort -u | while IFS= read -r file; do
    # Skip common directories that shouldn't be checked
    if [[ "$file" == */.pnpm-store/* || "$file" == */node_modules/* || "$file" == */dist/* || \
      "$file" == */.next/* || "$file" == */build/* || "$file" == */.pnp/* || \
      "$file" == */.yarn/* || "$file" == */output/* ]]; then
      continue
    fi
    # Check if file exists and is empty (0 bytes)
    if [ -f "$file" ] && [ ! -s "$file" ]; then
      echo "$file"
    fi
  done)

  # Find empty directories
  # First find all empty directories, then filter by git and common exclusions
  empty_dirs=$(find . -type d -empty \
    -not -path "*/.git/*" \
    -not -path "*/.git" \
    -not -path "*/.pnpm-store/*" \
    -not -path "*/node_modules/*" \
    -not -path "*/dist/*" \
    -not -path "*/coverage/*" \
    -not -path "*/.next/*" \
    -not -path "*/build/*" \
    -not -path "*/.pnp/*" \
    -not -path "*/.yarn/*" \
    -not -path "*/output/*" \
    -not -path "*/.nyc_output/*" \
    -not -path "*/test-results/*" \
    -not -path "*/playwright-report/*" \
    -not -path "*/playwright/.cache/*" 2>/dev/null | \
  while IFS= read -r dir; do
    # Skip if directory is ignored by git
    if ! git check-ignore -q "$dir" 2>/dev/null; then
      echo "$dir"
    fi
  done | sort)

else
  echo "Not a git repository. Scanning all files and folders..."

  # Fallback for non-git directories: use find with basic exclusions
  # Find empty files
  empty_files=$(find . -type f \
    -not -path "*/node_modules/*" \
    -not -path "*/dist/*" \
    -not -path "*/.git/*" \
    -not -path "*/coverage/*" \
    -not -path "*/.next/*" \
    -not -path "*/build/*" \
    -not -path "*/.pnpm-store/*" \
    -size 0 | sort)

  # Find empty directories
  empty_dirs=$(find . -type d -empty \
    -not -path "*/node_modules/*" \
    -not -path "*/dist/*" \
    -not -path "*/.git/*" \
    -not -path "*/coverage/*" \
    -not -path "*/.next/*" \
    -not -path "*/build/*" \
    -not -path "*/.pnpm-store/*" \
    -not -path "*/.pnp/*" \
    -not -path "*/.yarn/*" \
    -not -path "*/output/*" \
    -not -path "*/.nyc_output/*" \
    -not -path "*/test-results/*" \
    -not -path "*/playwright-report/*" \
    -not -path "*/playwright/.cache/*" | sort)
fi

# Count the number of empty files and folders
if [ -z "$empty_files" ]; then
  file_count=0
else
  file_count=$(echo "$empty_files" | wc -l | tr -d ' ')
fi

if [ -z "$empty_dirs" ]; then
  dir_count=0
else
  dir_count=$(echo "$empty_dirs" | wc -l | tr -d ' ')
fi

# Display results
echo ""
echo "==================== Results ===================="

# Display empty files
if [ "$file_count" -eq 0 ]; then
  echo "✓ No empty files found."
else
  echo "Found $file_count empty file(s):"
  echo "$empty_files"
  echo ""
fi

# Display empty folders
if [ "$dir_count" -eq 0 ]; then
  echo "✓ No empty folders found."
else
  echo "Found $dir_count empty folder(s):"
  echo "$empty_dirs"
fi

echo "================================================="
