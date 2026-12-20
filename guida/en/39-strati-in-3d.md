# Layers in 3D and 3D view of the map

## What «Layers in 3D» is

Keywords: layers in 3D, stack, separated layers, Palermo in layers, 3D view of the layers, in development, beta, stacked layers.

Typical questions: What does the «Layers in 3D» button do? Can I see the layers separated one above the other? Why is it in development?

The **«Layers in 3D»** button opens the page **«Palermo in layers»** with the map's **active** layers, together with their opacity and filters. There you choose a portion of the city and the layers become a **stack** of planes above the aerial photo, to be turned with the mouse or a finger. The feature is in development (β badge).

The button is in the toolbar (on a smartphone in the «Layers» sheet). It is off until at least one layer is on; the hint then says «Turn on at least one layer to see it in 3D».

---

## Choosing the area: territory or circle

Keywords: choose the territory, circle, radius, administrative area, district, neighbourhood, UPL, open the layers.

Typical questions: How do I choose the area to see in 3D? How large can the circle be? Why does the stack not open straight away?

The stack does not open by itself: first choose the area, then press **«Open the layers»**.

- **Circle**: coming from the map it is proposed at the centre of the view. The crosshair marks the centre: drag the circle to move it (or click on the photo) and set the **radius**, from 50 to 1000 metres. With a wider view a notice says the circle shown has a 1 km radius.
- **Administrative area**: choose district, neighbourhood or UPL in «Filters», or click the area on the map. With «+ Add» and «− Remove» you build an area made of several zones. A zone already set in the map filters arrives selected.

---

## The stack: list and controls

Keywords: stack list, eye, lay on the ground, spacing, rotate, from above, update the stack, change area, back to the map.

Typical questions: How do I hide a layer in the stack? What does Spacing do? How do I go back to the map?

The right panel lists the layers, with the number of features found in the area:
- the **eye** hides or shows the layer («Show all», «Hide all»);
- **«Lay on the ground»** brings the layer down to the photo, «Lift» puts it back;
- the **name** chooses the layer to click on.

Controls: **Spacing** (distance between planes), **Rotate**, **From above** / **In 3D**. «← Change area» goes back to the choice; «Layers: add or remove» reopens the layer panel, then «Update the stack».

**«Back to the map»**, or the browser's Back button, restores the map with the layers and view you had. Layers switched on or off in the stack do not go back to the map; «My layers» or catalogue layers added or removed there stay added or removed.

---

## Header, panels and tools of the section view

Keywords: section view header, footer, right panel, toolbar, Geoimage, Theme, Talia, Share, phone.

Typical questions: How do I share the section view? Where is Talia in the section view? Why are Table and Street View disabled?

The section view has the **header and footer** of the map (menu, Share, theme, coordinates). On the right are the panels Layers, Profile, RNDT, **Geoimage**, **Theme** and **Talia**; at the top the toolbar: home view, Table, RNDT, location, full screen, Street View, Talia and theme. With the stack open, **Table** and **Street View** are disabled; home view and location take you back to choosing the area; opening Geoimage shows the map, where the historical chart is overlaid.

**“Share”** creates a link that reopens the section view with the same layers and the same area (circle or combined territories); the stack opens with “Open the layers”.

On a phone the menu opens from the header; Table, RNDT, Geoimage, Theme and Talia are in the “Layers” sheet. With the stack open the list starts collapsed: the “Layers” button reopens it.

## What you see and the profile of a point

Keywords: click on a feature, profile in the stack, tooltip, image not clickable, aerial photo, surroundings.

Typical questions: Can I open the profile of a point from the stack? Why is a layer only an image? What happens to the basemap?

Hovering a feature shows a speech bubble; a **click** chooses its layer and opens the profile. Layers with no readable features (raster, historical maps) appear as **image only** and cannot be clicked. The chosen basemap is replaced by the **aerial photo**.

---

## Controls: mouse, keyboard, touch

Keywords: 3D controls, W A S D, wheel, right button, compass, joystick, zoom, tilt, touch, two fingers.

Typical questions: Which keys move me in the stack? How do I shift the stack? How do I use the stack on a phone?

**Mouse**: drag turns the stack; right button or Shift + drag shifts it; wheel zooms; click on a feature chooses its layer and opens the profile.

**Keyboard**: W S or ↑ ↓ forward and back; A D or ← → turn; Q E sideways; R F or Shift + ↑ ↓ tilt; + and − zoom; ? guide; Esc closes.

**Touch and navigator**: one finger turns; two fingers zoom and shift. With the **compass** drag the ring to turn and tap for north; the **joystick** moves; hold + and − and tilt.

---

## The 3D view of the map («3D view» button)

Keywords: 3D view, tilt the map, 3D navigator, compass, joystick, W A S D, Q E, R F, right button.

Typical questions: How do I tilt the map? What changes with the 3D view? How do I move?

The **«3D view»** button in the toolbar tilts the real map (not the stack). Only in this view does the **navigator** appear at the bottom left, with compass, joystick, zoom and tilt, the same as in the stack. The tilt goes up to 65°.

Controls of the guide «How to move in the 3D view»:
- **Mouse**: dragging moves the map; right button + drag rotates and tilts; wheel zooms; a click on a feature opens its profile.
- **Keyboard**: W A S D move the map, while held; Q E turn left and right; R F tilt; + and − zoom; ? opens the guide, Esc closes it.
- **Touch**: one finger moves; two fingers zoom, rotate and tilt; compass and joystick as above.

In 3D view the **«3D buildings»** layer extrudes the buildings and the **3D relief** shows the terrain (see `03-edifici-e-popolazione.md` and `02-territorio-e-urbanistica.md`).

---

## The layers in 3D on the presentation page

Keywords: 3D presentation, all the layers in 3D, fifteen layers, demonstration model.

Typical questions: Is there a demo of the layers in 3D? Where do I find it?

The **Presentation** page of the menu has a section «All the layers, in 3D»: «The map's fifteen layers, pulled apart one above the other: turn them with the mouse or a finger, tap a layer in the list to highlight it. In the app you do it with your own active layers, from the «Layers in 3D» button.» It has the controls Explode, Rotate, From above / In 3D, Zoom in and Zoom out. Dragging turns it, the wheel with Ctrl zooms, the keyboard arrows rotate and tilt. It needs JavaScript.

---

## Layer labels in Palermo in layers

Keywords: labels, layer names, layer cards, exploded view, layer legend.

Typical questions: How do I see the names of all the layers at once? What does the «Labels» button do?

In the layer stack the **«Labels»** button, next to «Rotate» and «From above», puts a card for every visible layer with its name and number of features, joined by a line to the edge of its disc and alternating left and right. The cards follow rotation, zoom and «Spacing»; click a card to select the layer. It is off when the page opens. On phones, or when the window is too narrow, the cards are not shown.
