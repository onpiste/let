#!/bin/bash

# Arrays to store task information
declare -a task_names
declare -a task_start_times
declare -a task_durations
declare -a task_exit_codes

script_start_time=$(date +%s)

# Function to run command synchronously and track it
run_task() {
  local name="$1"
  shift
  local start_time
  start_time=$(date +%s)
  task_start_times+=("$start_time")
  echo "[$name] Starting..." >&2
  local log_file="/tmp/${name}.log"
  touch "$log_file"
  "$@" > "$log_file" 2>&1
  local exit_code=$?
  local end_time
  end_time=$(date +%s)
  local duration=$((end_time - start_time))
  local duration_str
  duration_str=$(format_duration "$duration")

  task_names+=("$name")
  task_durations+=("$duration")
  task_exit_codes+=("$exit_code")

  if [ $exit_code -eq 0 ]; then
    echo "[$name] ✓ Completed successfully (${duration_str})"
  else
    echo "[$name] ✗ Failed with exit code $exit_code (${duration_str})"
    if [ -f "$log_file" ] && [ -s "$log_file" ]; then
      echo "[$name] Output (last 80 lines):"
      tail -n 80 "$log_file"
    else
      echo "[$name] No log file available"
    fi
  fi

  rm -f "$log_file"
  return $exit_code
}

# Function to format duration in human-readable form
format_duration() {
  local seconds=$1
  if [ "$seconds" -lt 60 ]; then
    echo "${seconds}s"
  else
    local mins=$((seconds / 60))
    local secs=$((seconds % 60))
    echo "${mins}m${secs}s"
  fi
}

echo "Starting sequential execution of lint, format, check, and cleanup tasks..."
echo ""

failed=0

run_task "lint:fix" pnpm run lint:fix || failed=$((failed + 1))
run_task "format:fix" pnpm run format:fix || failed=$((failed + 1))
run_task "check:fix" pnpm run check:fix || failed=$((failed + 1))
run_task "markdown-cleanup" bash -c 'echo "Removing consecutive empty lines from ai-command/ markdown files..."; find ai-command -name "*.md" -type f -print0 | while IFS= read -r -d "" file; do perl -0777 -i -pe "s/\n\n\n+/\n\n/g" "$file"; done' || failed=$((failed + 1))

wait_result=$failed
script_end_time=$(date +%s)
total_duration=$((script_end_time - script_start_time))
total_duration_str=$(format_duration "$total_duration")

if [ $wait_result -eq 0 ]; then
  echo ""
  echo "✓ All tasks completed successfully! (total: ${total_duration_str})"
else
  echo ""
  echo "✗ Some tasks failed. Please check the output above. (total: ${total_duration_str})"
fi

# Log timing summary
echo ""
echo "--- Timing Summary ---"
for ((i = 0; i < ${#task_names[@]}; i++)); do
  name="${task_names[$i]}"
  dur="${task_durations[$i]}"
  code="${task_exit_codes[$i]}"
  dur_str=$(format_duration "$dur")
  status="✓"
  [ "$code" -ne 0 ] && status="✗"
  echo "  $status [$name] ${dur_str}"
done
echo "  --- total: ${total_duration_str} ---"

if [ $wait_result -ne 0 ]; then
  exit 1
fi
exit 0
