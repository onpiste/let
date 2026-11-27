#!/bin/bash

# Count the files in the folder with more than 300 lines and output them in order by file name

# Get the folder path
folder=$1

# Use the find command to find all files, and use the wc command to count the number of lines, then filter out files with more than 300 lines, and finally sort the output
find "$folder" -type f \
    -not -path "*/node_modules/*" \
    -not -path "*/i18n-properties/*" \
    -not -path "*/mock/*" \
    -not -path "*/i18n/*" \
    -not -path "*/dist/*" \
    -not -path "*/.claude/*" \
    -not -path "*/.cursor/*" \
    -not -path "*/.vscode/*" \
    -not -path "*/.git/*" \
    -not -path "*/.github/*" \
    -not -path "*/.turbo/*" \
    -not -path "*/ai-command/*" \
    -not -path "*/.history/*" \
    -not -path "*/.cache/*" \
    -not -path "*/.logs/*" \
    -not -path "*/.next/*" \
    -not -path "*/.temp/*" \
    -exec wc -l {} + | awk '$1 > 300' | sort -k2 > result.txt

# Count the total number of lines of code
total_lines=$(awk '{ total += $1 } END { print total }' result.txt)

# Count the number of files with more than 300 lines
file_count=$(wc -l < result.txt)

echo "Total lines of code:$total_lines" >> result.txt
echo "Number of files with more than 300 lines:$file_count" >> result.txt

echo "The results are saved in the result.txt file."
