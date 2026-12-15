# Road analysis: climbs, descents and accessibility

## The «Analisi strade» (road analysis) layer

Keywords: road analysis, gradient, slope, climbs and descents, elevation profile, universal accessibility, driving direction, one-way, pedestrian areas, streets, paths, wheelchair, pushchair, bicycle, DM 236/1989.

Typical questions: How steep is this street? Where is the elevation profile of a street? Which streets in Palermo are wheelchair accessible? Where are the one-way streets? Which are the pedestrian areas?

In the Layers panel, in the **«Territorio»** group, section **«Analisi strade»**, there are six layers:

- **«Streets and paths by gradient»** (from zoom 10): each street is coloured by average gradient: **green** up to 5%, **yellow** 5–8%, **orange** 8–12%, **dark red** over 12%. Paths are dashed;
- **«Universal accessibility of streets»**: a 0–100 score per street (gradient and road surface), in four levels: good, fair, poor, critical;
- **«Driving directions»** (from zoom 12): one-way streets with arrows;
- **«Pedestrian areas»**;
- **«Crashes per street 2015–2023»**: streets coloured by number of crashes (none, 1–9, 10–49, 50–149, 150 or more). The legend has three charts: crashes year by year (2019 is missing in the source), crashes per km by gradient class (with a choice of all streets, main roads and local roads: traffic weighs more than gradient) and the ten most dangerous streets, which you can tap to see on the map;
- **«Isochrones: minutes from the nearest service»**: the network coloured by travel minutes (within 5, 10, 15 minutes, over) from stops, schools, emergency rooms, council offices or monuments, on foot, by wheelchair, by bike or by e-bike. From the legend you choose service, mode, view (on the flat, with the gradient, only what is lost) and time; a chart shows the neighbourhoods where the gradient pushes the most residents outside the chosen time.
- **«Where can I get to: roads reachable within a time»**: pick a point (click or drag the little figure) and the roads reachable within the chosen time, 1 to 30 minutes, are coloured by minutes. Choose who is moving (adult, child, elderly, wheelchair, bike, e-bike) and whether to count gradient, stairs and traffic lights. A chart gives the kilometres reached per time band. These are estimates on the OpenStreetMap network, not measurements.
- **«Route: the quickest way between two points»**: drag the A (start) and B (end) pins from the legend onto the map, or move them once placed, and the route is worked out automatically. Choose the mode (wheelchair, bike, e-bike); for wheelchairs you set the maximum gradient from 3 to 12 %, and when no route exists the legend says which limit would allow one. You get length, time, climb and descent, maximum gradient, stretches over 5 %, detour index and, for bikes, the extra distance caused by one-way streets. A chart shows the elevation profile: hover over it and the matching point appears on the map. Stairs are always excluded; surface, width, pavements and traffic lights are unknown: always check on site.
- **«Viewsheds: what you can see along the street»**: with the layer on, tap a street and, for each point (one every 5 m, 100 m radius), the app works out what can be seen between building facades: a yellow halo shows the visible area, a coloured compass shows which items count in each direction (greenery, quietness, human scale, enclosure, sea view, shops and services). The black point can be dragged along the street (and onto another street if you move it over one) and the legend gives a score from 0 to 100. In the street card, under the profile, the «Exposure compass» section shows the arc score, the values, sentences explaining the result and score bars along the route. Monuments and offices appear on the map but do not count towards the score. The calculation runs in the browser and downloads buildings only around the street: the first time it may take a few seconds. It is our own model, not checked on site.

Thresholds follow the Italian decrees DM 236/1989, DM 557/1999 and DM 6792/2001. Elevations come from the 5 m digital terrain model (HR-DTM-5m): they are estimates, not a compliance check. The model is «bare earth»: bridges and underpasses are flattened onto the ground.

## The street card

Keywords: street card, Road analysis tab, elevation profile, climb, descent, maximum gradient, elevation, crashes, margin of error.

Typical questions: How much does this street climb? What is the maximum gradient? How many crashes happened on this street? What does the margin of error mean?

Click a street or path, even with the layer off, and the **«Road analysis»** tab appears in the right-hand card: identification (type, length), gradient (climb and descent, average and maximum gradient over 20 m, elevations), universal accessibility with its margin of error, crashes 2015–2023 and the **elevation profile**. Hover over the chart to read the elevation at each point; the «i» icon explains how to read it. At the bottom of the card there is a link to the full «Salite e discese di Palermo» app by PalermoHub (route, viewsheds, 3D view and rankings): https://palermohub.opendatasicilia.it/analisi_strade.html
