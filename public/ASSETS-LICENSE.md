# Body model

`body.bin` and `body.json` are built by `tools/build-body-assets.mjs` from the base mesh and shape targets of the
MakeHuman project, taken from the MPFB 2.0.18 download. The project publishes these core assets under
**CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/) and states that no attribution is needed:

- https://static.makehumancommunity.org/about/license.html
- https://static.makehumancommunity.org/mpfb/faq/build_other_chargen.html

No MakeHuman or MPFB program code (AGPL/GPL) is used in this project.

## Appearance assets

The files under `appearance/` are converted from the [CC0 MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) and the [MPFB base mesh](https://github.com/makehumancommunity/mpfb2/blob/3527e72fdb70c4f2669ba8456e906bcc01eea982/src/mpfb/data/3dobjs/base.obj). The source credits Data Collection AB, Joel Palmius and Jonas Hauquier. These assets are published under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

`node tools/build-appearance.mjs` verifies the downloads, checks vertex correspondence with the existing body, converts the triangle UVs and attachment weights to binary data, and compresses the textures to WebP. This conversion requires curl, unzip and ImageMagick. All runtime assets are served locally with the app.

The skin pictures come from the same pack: `young_asian_female`, `young_caucasian_male2`, `young_african_female` and `young_african_male`. The dark ones load only when a dark tone is chosen.

## Joints and face

`rig.bin` is built by `tools/build-rig.mjs` from MakeHuman's joint weights for the game-engine skeleton and from its face shape targets, with the amounts listed in `tools/faces.json`. Both are published under CC0 1.0 with the base mesh.
