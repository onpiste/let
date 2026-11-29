#!/bin/bash
# Usage: ./update_version.sh <new_version>
# FORMAT IS <0.0.0>

set -eu

usage() {
  echo "Version format <$1> isn't correct, proper format is <0.0.0>"
  exit 1
}

version_pattern='^[0-9]+\.[0-9]+\.[0-9]+$'

if ! [[ "$1" =~ $version_pattern ]]; then
  usage "$1"
fi

new_version="$1"

# Update every package.json without touching node_modules
find . -name 'package.json' -not -path '*/node_modules/*' -print0 |
  while IFS= read -r -d '' file; do
    NEW_VERSION="$new_version" \
      perl -0pi -e 's/("version":\s*")[^"]+(")/$1$ENV{NEW_VERSION}$2/' "$file"
  done

echo "Updated versions to $new_version"
