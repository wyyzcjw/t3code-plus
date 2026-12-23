# TPlus Code brand icons

All channels use [the supplied glossy T+ artwork](codeplus/source.png). Keep its transparent canvas for Linux and web. macOS, iOS and Apple touch icons use the tile without the transparent margin. Finder can shrink padded ICNS artwork onto a second rounded background. The [matching vector mark](codeplus/logo.svg) supplies the silhouette for Android and monochrome surfaces.

Run `vp run icons:export` to regenerate the tracked renditions, including the desktop launcher copies, public web assets, mobile launch screens and Icon Composer PNG layers. Run `vp run icons:export:android` for just the Android images. The scripts use the workspace version of Sharp.

If the source artwork changes, review the tile and glyph bounds in [the exporter](../scripts/export-brand-icons.ts) against the new image. Keep the mobile welcome animation and splash frame aligned. Mirror changes to the vector path in the template icons and wordmark components checked by the branding guard.

Run `vp run icons:check` for a read-only comparison of generated files and `vp run plus:check-branding` for brand references and wordmarks.
