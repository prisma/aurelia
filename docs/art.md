# Artwork and rendering

The [opening film](../src/world/film.ts) and battle use the same WebGL scene. The renderer builds soldiers, horses, buildings and terrain in code with [Three.js](https://threejs.org/) under the [MIT license](three-LICENSE.txt). The seven original images below were generated with ImageGen and encoded as WebP. The game serves them from [public/art](../public/art/).

## How the scene is built

- [Models](../src/world/models.ts) and [army instances](../src/world/army.ts) share geometry. The [troop shader](../src/world/troop-shader.ts) animates the soldiers and samples the armour and material sheets. The [motion code](../src/world/motion.ts) blends the poses received over [WebSockets](websockets.md).
- The [landscape](../src/world/landscape.ts) reuses shaded ground and sky while the command camera is still. Terrain depth, troops, vegetation, water and effects update every frame. Moving the camera resumes full shading. [Scenery sections](../src/world/sections.ts) skip geometry outside the view.
- The [river](../src/game/river.ts) supplies the shape of the channel and crossing speeds. The [terrain](../src/world/relief.ts) uses the same triangles for soldier placement, camera clearance, picking and the [tactical map](../src/client/map.ts). The [water shader](../src/world/water.ts) adds ripples, bright shallows and reflections.

## Image sources

The original generation prompts are preserved below each asset. Keep the layout of texture sheets consistent with [the shader](../src/world/troop-shader.ts) and [interface styles](../public/style.css) when replacing them.

### [aurelia.webp](../public/art/aurelia.webp)

Regional directory and waiting room background.

<details>
<summary>Image prompt</summary>

Use case: historical-scene, original premium AAA historical strategy game key art.
Create a breathtaking WIDE 16:9 edge-to-edge cinematic painting with photorealistic texture and light, an ancient Roman commander looking over his vast army and a sunlit Italian valley before battle. A visually arresting heroic subject, carefully art directed for a video game main menu without UI.
Very specific composition: single monumental Roman general in the foreground on the RIGHT HAND THIRD, seen from BEHIND in three-quarter rear view facing subtly to the left into the scene, his face hidden in shadow under his ornate battle-worn bronze Roman galea with huge deep crimson horsehair crest. Helmet at x=76%, top of plume near y=8%. A broad magnificent deep scarlet wool cloak with beautifully lit billowing folds clasped to his shoulders and falling down his back to the bottom right. Elaborately embossed antique dark bronze and gold ornate Roman armor glinting, segmented metal shoulder plates, scratched brass, leather straps, visible arm. Show from the hips up, grounding the right side, silhouetted against bright sky. Rich tactile detail.
Midground, a sea of many small legionaries and glinting helmets with a few striking vertical dark-red rectangular vexillum battle standards with golden laurel insignia and bronze eagles, flowing in wind, marching down a dusty hillside toward an incredible deep vista. In the CENTER beyond him a winding glimmering river leads to a distant stone Roman aqueduct on many arches and hilltop citadel amongst cypresses. Massive hazy blue slate mountains receding in layers. Gorgeous dramatic turbulent storm clouds opening to a warm blazing golden late afternoon sky on the middle right, powerful sunbeams stream through dust, golden rim light silhouettes the crimson crest, epic atmospheric perspective. Cool deep charcoal and dark petrol shadows contrasting rich carmine reds and radiant warm ivory gold in sunlight. The LEFT 40 percent of frame is painterly dark negative space of shadowed storm clouds above a shadowy hillside and distant armies below in very deep shadow, low contrast, naturally very dark on the left. All bright points and the hero are on the right. Subtle flying cinders. Prestige cinematic realism with fine oil-brush detail reminiscent of a historical movie poster, extraordinarily high production value, emotional, grand, gorgeous. No letters, no typography, no UI, no frame, no logos, no watermark. Landscape widescreen 16:9.

</details>

### [apennines.webp](../public/art/apennines.webp)

Mountain panorama behind the terrain.

<details>
<summary>Image prompt</summary>

Use case: photorealistic-natural. Asset type: EXTRA WIDE PANORAMIC SKYBOX TEXTURE for a realistic 3D game. Create an exceptionally stunning seamless ultra-wide 3:1 landscape panoramic vista (as wide as possible). Flat level horizon. Distant view across the mountains of the central Italian Apennines at golden hour, a dramatic magnificent luminous sky taking up the top 70% of the image. Monumental baroque clouds in slate blue with ivory golden edges and small wisps of cirrus against clean soft dusky azure sky. Brilliant warm golden-white sun breaking through clouds low in the sky 60 percent from the left and 57 percent down the image. Sun crepuscular rays flowing down through dramatic clouds onto distant mountains, volumetric atmospheric perspective, sunlit haze. Bottom third only: layered rugged blue-gray and warm grey hazy mountain ridges rise on either edge with a lower valley in the center, their base fading into creamy peach luminous golden dusty haze at bottom edge. The mountains are ALL FAR AWAY, a vast scale, fine crags and ridges. NO FOREGROUND. NO NEAR objects. No people, no ground plane or fields or flowers, no water, no buildings, no trees, no silhouettes, no writing or border. Vivid and cinematic and majestic, slightly painterly realism, widescreen epic movie cinematography, long distance photography, edge to edge sky and distant mountains, HDR natural complementary palette, warm honey sunlight contrasting cooler blueish shadows.

</details>

### [cohorts.webp](../public/art/cohorts.webp)

Five portraits in selection order, from Legionaries to Cavalry.

<details>
<summary>Image prompt</summary>

Use case: stylized-concept. An atlas of exactly FIVE equal-width narrow vertical historical portrait paintings for a strategy game. Overall image ratio 3:1 ultra-wide horizontal strip. Every fifth of the image is one full bleed separate portrait. All five isolated portraits side by side are identical in size. Same high production value intricate photoreal cinematic painting style across all, golden back and side lighting, warm dust and sparks in smoky dark backgrounds, dramatic chiaroscuro, very crisp painterly detail in bright bronze, black and crimson. Ancient Roman soldiers in 1st century military uniform. Each portrait is a close-up head and shoulders of ONE different man facing towards the RIGHT. Their helmet tops at 10 percent, eyes at 40 percent, chin 65 percent height. Each fills the vertical panel. First far left: battle hardened Roman legionary with bronze imperial Gallic helmet, no plume, cheek pieces and red tunic and the edge of his red shield. Second: a very imposing Roman praetorian elite with ornate black and gold full faced helmet, tall bright red crest, deep red cloak. Third: spearman with open faced gold simple helmet and a tall broad leaf-bladed iron spear held upright next to his head. Fourth: rugged light bearded archer in dark olive hood, with his longbow out and a quiver of arrows behind shoulder. Fifth far right: Roman cavalryman with gold winged helmet and cream white plume riding, the head of his brown horse partially visible. No lettering, no borders, no gaps, no words or numbers, no frame or symbols. Five independent character portraits arranged side by side evenly spaced in a single row across a very wide image, all distinct.

</details>

### [meadow.webp](../public/art/meadow.webp)

Repeating grass texture for the valley floor.

<details>
<summary>Image prompt</summary>

Use case: photorealistic-natural. Game asset. A square TILEABLE seamless photogrammetry albedo ground terrain texture of a wild grassy field in dry summer in Tuscany from straight above, top down, ortho. Photo covers an 8 by 8 meter square of meadow. Soft irregular patchy mix of short small-bladed straw ochre yellow-green and dry pale tan grasses, tiny dark olive herbs, small scattered pale limestone pebbles and occasional earthy light brown spots of bare soil. Predominantly grass. Ultra naturalistic realism with extremely detailed fine varied, tactile grass blades and sharp pebbles. Muted earthy green and straw tones. Uniform distribution, no obvious large features, no paths, no horizon, no large stones or bushes. Even flat overcast illumination, NO directional shadows, NO gradients, NO vignette. Edge to edge PBR diffuse texture, seamless tile, same light and color on all edges. Photographic. Square.

</details>

### [grove.webp](../public/art/grove.webp)

Tree cutouts for the surrounding countryside.

<details>
<summary>Image prompt</summary>

Use case: photorealistic-natural. Game texture atlas, isolated cutouts of Mediterranean trees with a TRANSPARENT BACKGROUND. Wide 3:1 image divided into three equal square cells, NO grid lines. Each third contains one separate asset. First left square contains a single beautiful umbrella pine tree, a mature Italian stone pine with slightly curved trunk, spreading branches, wide flat rounded crown and dense dark olive needles. Center square contains a single small gnarled olive tree with irregular canopy, silver-green leaves and detailed bark. Right square contains THREE separate tall thin dark green individual Italian cypress trees evenly spaced apart with gaps between, each fills the tile vertically. The trees do not overlap or touch each other, all fully visible including trunk bases, small margins, all rooted at the same baseline on the bottom. NO ground shadow, NO earth or grass. Realistic photographic foliage with intricate fine detail, warm sunlight from the upper right hitting leaf clusters behind and dark rich shadowy foliage underneath, natural irregular edges, high contrast. No objects besides the isolated trees, no text or labels, no outlines. Alpha transparency background.

</details>

### [armament.webp](../public/art/armament.webp)

Shield faces and armour materials.

<details>
<summary>Image prompt</summary>

Create a square texture atlas for an original premium photorealistic Roman game. A flat fully filled SQUARE 3-column by 2-row grid. Six equal portrait rectangles, each rectangle exactly 2:3, no space between, touching edges. All are ortho flat rectangular ARTWORK textures, no depth beyond shallow relief. Each fills its rectangle EDGE TO EDGE perfectly rectangular with straight corners. No text. Very high detail, physically realistic aged burnished metallic gold engravings, velvet dark shadows in relief and sunlit gold highlights. Subtle noise, scratches, paint chipping, wear, dirt, highly tactile.
TOP ROW occupying exactly top 50 percent of image: THREE different individual designs for the front faces of ancient Roman legionary shields, flat rich crimson vermilion coated wood panels with intricate but bold gold designs, rectangular bright polished brass rim on all four sides, brass raised round central boss exactly at the center of EACH PANEL at 25 percent image height. Top LEFT texture: deep red Roman scutum with large striking bright gold feathered wings spreading symmetrically from the central boss, stylized lightning bolts radiating in four diagonal directions above and below, gold ancient meander border. Top CENTER texture: rich blood red Praetorian scutum, regal large raised gold imperial eagle with spread wings, ornate gold laurel wreath surrounding round central boss, black decorative detailing. Top RIGHT texture: crimson Roman scutum with dramatic gold eight pointed sunburst, four long lightning bolts and raised gold embossed riveted edge trim. Striking, clear designs legible at small size.
BOTTOM ROW occupying exactly bottom 50 percent: three full-bleed portrait panels of richly textured armor materials without any silhouette or person, no shield. Bottom LEFT texture: close view of a Lorica segmentata, five horizontal bands of dark burnished steel overlapping horizontally, with fine brass edges and rivets, two vertical reddish leather straps with rows of small brass fittings. Bottom CENTER texture: blackened ornate bronze armor panel with antique gold engraving of a rearing winged horse and laurel leaves symmetrical, heavily sculpted embossed, gorgeous light and shade. Bottom RIGHT: dark oxblood fine leather panel with rows of fine shiny brass scale mail over the top two thirds, leather straps. Grounded cinematic historical realism. Absolutely no typography, no numbers, no background, no gaps, no rounded corners, no people, no perspective. Flat square atlas of material maps.

</details>

### [materials.webp](../public/art/materials.webp)

Portrait details, metals and cloth.

<details>
<summary>Image prompt</summary>

Square PBR texture atlas for an epic ancient Roman strategy game, one 3x3 grid of NINE equally sized perfect square full bleed cells touching each other edge-to-edge, every tile exactly 1/3 of the width and height. Photorealistic game production textures. No gaps or outlines between cells. Grounded cinematic realism, incredibly clear and intricate.
TOP ROW THREE SQUARE TILES: exactly three facial textures for Roman legionary soldiers, three different adult rugged men, directly facing the viewer with determined stern expressions, STRAIGHT ON, aligned facial features. ULTRA CLOSE CROP so each face occupies its entire square, cropped at the chin and forehead, no neck or hair or background visible, eyes at 40% height. Left: 32 year old tanned olive skin with intense eyes and thick black stubble, dark brown eyes. Center: 45 year old veteran light brown skin, dark short beard with some grey, dark eyes. Right: 26 year old stern young adult, light complexion, green eyes and pale stubble. Even soft lighting, no helmets, no clothing, no hair above forehead, no labels.
MIDDLE ROW THREE SQUARE TILES: detailed metal materials, perfectly flat, filling every square entirely. Left: dark polished ancient hammered weathered bronze with scratches and patina and tiny dents. Middle: embossed Roman golden acanthus leaf arabesques on dark brass background, ornamental antique greco roman engraving with a band of gold studs in the middle. Right: close up metallic worn scratched blue steel plate, gunmetal silver.
BOTTOM ROW THREE SQUARE TILES: Left: crimson red wool fabric with tight deep flowing VERTICAL folds, worn ancient gold meander hem pattern across the bottom edge, detailed cloth, evocative. Middle: A solid deep crimson field covered completely in fine long dense red horsehair fibers running VERTICALLY straight down in clumps, like red crest bristles, dark rich shadows. Right: close-up of a brown chestnut horse's short glossy dark brown fur, detailed texture, no features. No typography, no text, no labels or annotations, crisp square picture, precisely align rows and columns of tiles!

</details>
