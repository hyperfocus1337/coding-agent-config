# Failure behavior

Processes have a 30-second timeout. Command-hook configuration also imposes an overall timeout, which can terminate a large changed-file check before it reports. Use the explicit full-repository command for broad checks without that hook-level limit.
