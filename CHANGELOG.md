# Changelog

## 1.0.0

- Initial release. Port of the IntelliJ DiffLink plugin to VSCode.
- Detects `@DiffLink:path/to/file` and `@DiffLink:source, destination` markers.
- Click the CodeLens above the marker line, or the gutter icon's hover, to open VSCode's built-in diff viewer.
- Error CodeLens + red gutter icon when a referenced path can't be resolved.
