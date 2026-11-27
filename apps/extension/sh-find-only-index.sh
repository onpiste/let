#!/bin/bash

# Find folders that contain only a single file named "index.*"

# Get the folder path (default to current working directory)
folder=${1:-$(pwd)}

# Function to check if a directory contains only an index.* file
function check_directory() {
  local dir="$1"
  
  # Count all files in the directory (excluding directories)
  local file_count=$(find "$dir" -maxdepth 1 -type f | wc -l)
  
  # If exactly one file exists
  if [ "$file_count" -eq 1 ]; then
    # Check if the single file matches index.*
    local index_file=$(find "$dir" -maxdepth 1 -type f -name "index.*")
    if [ -n "$index_file" ]; then
      echo "$dir (contains only: $(basename "$index_file"))"
      return 0  # Found an index-only folder
    fi
  fi
  
  return 1  # Not an index-only folder
}

# Exclude common directories we don't want to check
echo "Searching for folders with only an index.* file in: $folder"
echo "This may take a while for large directory structures..."

# Find all directories except excluded ones
folder_count=0
while read -r dir; do
  
  # Skip the root folder
  if [ "$dir" = "$folder" ]; then
    continue
  fi
  
  # Check if this directory contains only an index.* file
  if check_directory "$dir"; then
    folder_count=$((folder_count + 1))
  fi
done < <(find "$folder" -type d \
  -not -path "*/node_modules/*" \
  -not -path "*/dist/*" \
  -not -path "*/\.*" \
  -not -path "*/\.*/*")
echo "----------------------------------------"
echo "Total folders containing only an index.* file: $folder_count"