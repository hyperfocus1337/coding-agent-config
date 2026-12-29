# Install betterleaks

Both checks need betterleaks 2 on `$PATH`. Without it, the betterleaks scan does nothing and the binary scan blocks each newly added binary. Install betterleaks with one of these commands:

```sh
brew install --cask betterleaks/tap/betterleaks # macOS
go install github.com/betterleaks/betterleaks/v2@latest # any platform with Go
```

The sandbox image already has betterleaks, from the `mise.toml` of coding-agent-sandbox. On another Linux machine without Go, put a release binary on `$PATH`:

```sh
mkdir -p ~/.local/bin
curl -sL https://github.com/betterleaks/betterleaks/releases/download/v2.0.3/betterleaks_2.0.3_linux_arm64.tar.gz | tar xz -C ~/.local/bin betterleaks
```

The version is in both the tag and the file name. Check the [releases page](https://github.com/betterleaks/betterleaks/releases) for the current version and your architecture.
