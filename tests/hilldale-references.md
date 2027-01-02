# University Avenue west, Hilldale and Sheboygan Avenue

The district west of the campus grid. It continues University Avenue from x = −3584 past Shorewood Boulevard, Blackhawk Avenue and Midvale Boulevard to North Segoe Road. South of the avenue it takes in Hilldale: Price Place, The Plaza, both parking ramps, Target and the streets around them as far as Heather Crest. West of Segoe Road it follows Sheboygan Avenue past Madison Yards and Eau Claire Avenue to North Whitney Way. The campus, height, shoreline and lighting files are unchanged.

## Extent

| | West | North | East | South |
| --- | --- | --- | --- | --- |
| Data | −5760 | −128 | −3584 | 768 |
| Limit of travel | −5650 | 88 | campus limit, −3474 | 656 |

Coordinates are metres from 43.077° N, 89.4° W, with x east and z south. The strip between the two limits keeps the end of the data out of reach. Beyond it, the distant hills continue as before. Inside it they sink below the streamed ground near the camera, in WebGL 2 and in native WebGPU.

Shared rooms still end at the campus limit, because the positions that clients and the server exchange stop there. The district is closed while a visitor is in a room. Motorcycles also stop at the old limit: `src/road-rules.js` has no streets here yet.

## Sources

- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0: streets, paths, footprints, land use, trees and street furniture. The base timestamp of the extract is 2027-01-02T08:07:21Z.
- [U.S. Geological Survey 3DEP](https://www.usgs.gov/3d-elevation-program), public domain: [the 2017 Dane County lidar survey](https://usgs-lidar-public.s3.amazonaws.com/WI_DaneCo_2017/ept.json) for the ground, roofs and tree crowns.
- Booking sites for the SpringHill Suites at 4601 Frey Street, which opened after the lidar flight: [Northstar Meetings Group](https://www.northstarmeetingsgroup.com/Meeting-Event-Venues/Madison/Convention-Hotel/SpringHill-Suites-Madison-p59430401) and [HotelPlanner](https://www.hotelplanner.com/Hotels/292408/Reservations-Springhill-Stes-Madis-Marriott-Madison-4601-Frey-St-53705). Both list 11 floors.

The mall is one footprint in OpenStreetMap with a building part for each tenant. Where the roofs of the tenants differ by more than 2 m in the lidar, the generator cuts the footprint and gives each piece its own height. The pieces are 5.1 to 10.3 m high.

These heights are assumptions:

- The hotel tower is 34.7 m high for its 11 floors and stands on the west end of the footprint. The low wing is 7.6 m high.
- Most buildings without a roof in the 2017 survey are the size of a garage. They had nothing to measure and are 3.5 or 4.2 m high.
- The parking ramp at Madison Yards is 15.5 m high for five decks and the shop next to it 9.2 m for two tall floors, both from street photographs. The other new buildings there have a number of floors on the map.
- Anything else built or altered after 2017 has the wrong height.

From x = −5056 to −5232 University Avenue crosses the railroad on a bridge. The game has no bridges here, so the generator lets the avenue down a bank at 6% instead, and the tracks cross it at grade.

## Shops and nearby buildings

`src/hilldale-mall.js` models the mall, Target, both parking ramps, the hotel, the rowhouses on Midvale Boulevard and two neighbors. Positions, widths, names and heights come from the map and lidar. Open street photographs on [Panoramax](https://panoramax.xyz) guided the colors and materials of the buildings below. They are by the contributors hobbesvsboyle (October 22) and slinky309 (the other dates), under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The game does not contain the photographs, and nothing was traced or measured from them.

| Building | Photographs |
| --- | --- |
| sweetgreen, gorjana, SEPHORA and the glass corner at the south end | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=29143865-32e2-4f1f-89f1-663ea677be31), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=3f25dc85-fb96-4f29-8455-53efae503fdd), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=e1d0085f-5894-43ae-bf73-e99cb95032e3) |
| South wall on Heather Crest | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=60e75f2d-5e02-4046-b835-b77554bdaa73) |
| [solidcore] and the former brew pub | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=93f63b33-9d00-4150-a6dd-a3c86f164348), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=d6f1bc6e-e406-48fc-8cb7-63f44be2f15b) |
| South ramp on Midvale Boulevard | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=cd5b109b-5cff-4c2f-9b5f-411ebb9ced11), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=fbb2efe8-8002-40d6-839f-a588d35fdbc6) |
| Four rows of houses on Midvale Boulevard | [2025-09-24](https://api.panoramax.xyz/#focus=pic&pic=b7ee86e5-fc72-4bf3-8cb1-99e96e5bedd5), [2025-09-24](https://api.panoramax.xyz/#focus=pic&pic=b84a4e7f-7a3f-42af-8a9a-7132d248f4d5), [2025-09-24](https://api.panoramax.xyz/#focus=pic&pic=dbd92c74-b9b9-4679-bc4e-69c5973b7016) |
| Target from University Avenue | [2025-10-26](https://api.panoramax.xyz/#focus=pic&pic=1480056e-f82e-462a-9f26-fc2e9838e667), [2025-10-26](https://api.panoramax.xyz/#focus=pic&pic=3d42da1f-a614-4c9d-a855-d7d6e42945cb), [2025-10-26](https://api.panoramax.xyz/#focus=pic&pic=bf6e294b-4824-4e69-87ec-3ea0379a65f7), [2025-11-26](https://api.panoramax.xyz/#focus=pic&pic=68ba761e-1ecc-4368-a126-3b9bdaf3b9f4), [2025-11-26](https://api.panoramax.xyz/#focus=pic&pic=485bbe9e-741c-4e18-88c0-80e948ad7c65) |
| Hotel, from a distance | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=be29dfc4-8f3d-4097-b826-7b6f4feb9082) |

There were no open photographs of Price Place north of the south end, of The Plaza or of Hilldale Way. `src/hilldale-stores.js` and a few entries in `src/hilldale-mall.js` follow photographs published by the shops, the mall or its architects instead. They are under copyright, so they only informed the layout, colors and materials. None is in the repository, and nothing was traced.

| Front | Source | Taken from it |
| --- | --- | --- |
| Apple | [Apple Hilldale](https://www.apple.com/retail/hilldale/) | Portal of pale panels in twelve columns, five clear panes with the doors in the middle one, light ceiling with four dark tracks, oak tables and niches, screen on the back wall, white brick at the sides |
| Sur La Table | [Arrowstreet](https://www.arrowstreet.com/portfolio/hilldale-shopping-center/) | Tan stone, dark grey front, striped awnings, red doors, steel pylon |
| Macy's on Price Place | [Arrowstreet](https://www.arrowstreet.com/portfolio/hilldale-shopping-center/) | Bowed glass hall in dark green frames, brick piers on stone bases, pavilions. That this hall is the one on Price Place is inferred from the plan |
| Faherty | [Arrowstreet](https://www.arrowstreet.com/portfolio/hilldale-shopping-center/) | White panels and black awnings of an earlier tenant at the corner |
| Crescendo, Forage Kitchen, Rowan and Lush | [The Plaza](https://hilldale.com/tenants/the-plaza/) and [Hilldale](https://hilldale.com/) | Cream panels, piers of split stone, black frames, pylons between shops |
| Levi's | [KSW Construction](https://kswconstruction.com/lululemon/) | Dark brick, cedar sign and pale wood frames of an earlier tenant at 574 |

lululemon is at [578 N Midvale Boulevard](https://hilldale.com/tenants/newlululemon/). No photograph of that front was found, so its walls, windows and displays are an estimate. Its door is on the short wall that cuts the corner of the block. The room behind the glass of the Apple Store is 8.5 m deep and cannot be entered.

Everything else there except the name, place and width of a shop is an estimate: walls, colors, signs, awnings and doors. So are Macy's entrance on the west side, the market's entrance, the north ramp, which copies the south one, the low wing of the hotel, the side each name is on at the corner of Frey Street, and the width of each house in the rows.

The south end has no tenants in the map, so those four fronts are placed by hand. Title Nine is in the map twice, and both places have its name. Names are lettered in the alphabet of the game. There are no logos.

## Sheboygan Avenue

`src/sheboygan-avenue.js` models 25 buildings along the avenue and on Segoe Road. Footprints, names and most heights come from the map and lidar. Colors, materials, roofs and the order of windows and balconies follow open street photographs by hobbesvsboyle on Panoramax, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). As above, no photograph is in the repository and nothing was traced.

| Building | Photographs |
| --- | --- |
| Walk-ups of whitewashed brick west of Segoe Road | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=f424551b-2db6-4828-b35c-0090fd51c9fd), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=1da46060-45cf-442b-8bfa-fab3a604d53e), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=49e5c30a-dd88-487a-9d0f-25b13508305a), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=8db33c14-f048-4f7b-a614-2b6579e7dcc6) |
| Ramp, offices and apartments at Madison Yards | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=5f339c70-1770-4c8b-9782-a3bbb727a074), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=4e43f977-953b-47d7-9e00-8e04a8c1bb73), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=a4033e70-e707-440e-b4f8-5a07dca9e128), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=c965c7f0-ab04-4493-b926-83b032e85c1e) |
| Hill Farms State Office Building and the state ramp, 4846 | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=339fc7af-ac42-4dd9-ad32-3d7a72967e95), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=628b05fc-f226-48e1-b270-e57136241efd), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=34875e1a-a043-4863-877e-861b2ef5f09a) |
| Park Tower, 4801, and Hilldale Tower, 4817 | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=b3b7d9f9-eb1f-48a7-98a9-cef2109d284b), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=34875e1a-a043-4863-877e-861b2ef5f09a), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=d611fed6-de40-4700-92d6-12b7535f4247) |
| 4833 | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=205137e2-590f-4eba-8ffa-3df1010313b1), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=42818c58-5f1b-422c-9206-31284133a212), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=c0862023-5255-4b2d-becf-56ae65963c72), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=6befd9a9-d60a-4138-9d98-52383e3a8fdb) |
| 4849 and 4859 | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=d46f2ec9-c350-4dc9-8b50-d9ca43de130b), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=1ac8739b-38bd-45d8-bc6f-1e884161d06c), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=a6f683c2-a813-414e-baa7-5422be74ca59), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=f249b2b2-b171-4106-8854-cf910f700be5) |
| 5001 and 5015 | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=6892a153-4e46-4cba-bb72-c035dddfbf30), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=a4088a1b-db08-4866-904b-9c2fd0355f65) |
| Chapel Hill, 5002 | [2025-10-11](https://api.panoramax.xyz/#focus=pic&pic=4f3934ac-a10a-4ec6-8a1e-673166ab792a), [2025-10-11](https://api.panoramax.xyz/#focus=pic&pic=1d804fb4-db1a-4568-9509-5207180a91f6), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=315c1428-19d0-4196-a062-3cce7707f4bf) |
| 5019, 5021, 5022 and the red-brown brick building at the west end | [2025-10-11](https://api.panoramax.xyz/#focus=pic&pic=09a8d760-c414-4eff-9d86-03f18dd0bd29), [2025-10-11](https://api.panoramax.xyz/#focus=pic&pic=7edd6c53-ca1f-4fae-9934-87ae851e85a3), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=bc5fb593-f8f5-4d5f-ad67-0089e2823e4f), [2025-10-11](https://api.panoramax.xyz/#focus=pic&pic=16388f70-6b86-4286-b5d1-f9bca007374b), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=44a1d4cd-c36d-408e-bf90-2ec688946f77) |
| American Red Cross | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=a6f683c2-a813-414e-baa7-5422be74ca59), [2025-10-11](https://api.panoramax.xyz/#focus=pic&pic=b9c8cd1e-1737-4cee-b179-34ed47a4f91a) |
| Weston Place, the Venture and Coventry on Segoe Road | [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=c965c7f0-ab04-4493-b926-83b032e85c1e), [2025-10-22](https://api.panoramax.xyz/#focus=pic&pic=5f339c70-1770-4c8b-9782-a3bbb727a074) |

These are estimates: every side that does not face a street, floor counts that the map does not have, the size of windows and balconies, and the base of the towers on Segoe Road. 530 N Eau Claire Avenue and the third whitewashed building stand behind the others and copy them. 5029 is hidden by trees in the photographs, so it has the general look of an apartment building, and so do the buildings that do not front the avenue. The low brick wall along the sidewalk, the log wall at the west end and the red bus lane are missing. Buildings have no name signs.

## Rebuild

Run from the project root with Python 3, NumPy, SciPy, Shapely 2, rasterio, laspy, lazrs and pyproj.

```sh
work=$(mktemp -d)
curl -fsS https://overpass-api.de/api/interpreter -o "$work/osm.json" --data-urlencode 'data=[out:json][timeout:60][bbox:43.068935,-89.472300,43.079304,-89.442436];
(
  way[building];relation[building];way["building:part"];
  way[highway];way[railway];way[barrier];way[amenity=parking];
  way[leisure];way[landuse];relation[landuse];way[natural];
  node[natural=tree];node[highway];node[amenity];node[shop];way[shop];
);out geom;'
python3 scripts/hilldale-lidar.py "$work/lidar"
python3 scripts/hilldale.py "$work/osm.json" "$work/lidar"
```

The lidar step downloads 434 tiles, 103 MB. The map query returns current data, so compare the counts below after a rebuild. Both scripts accept another rectangle as `west north south`, in multiples of 128 m.

This revision has 705 buildings, 1144 road and path segments, 100 surface areas, 2804 trees, 174 fixtures and 122 shop fronts. The two surveys overlap for 12 m at x = −3584. Their median difference there is 0 m, 95% of the samples are within 0.09 m and the largest difference is 0.58 m. The game blends it out over 32 m.

## Format

`public/world/hilldale.gz` is gzip-compressed JSON.

- `bounds` is west, north, east and south. `grade` has one row per `step` metres from north to south. Each row begins with its first elevation in centimetres above the lake, followed by the differences.
- `buildings`, `roads`, `areas`, `trees`, `props`, `walls` and `gardens` have the fields of `campus.gz`. A building replaces the campus building with the same number. The campus extract already had those within 260 m of the grid, with guessed heights.
- `crossings` lists the index of a road and its paint. `oneway` lists the index, the direction along its points and whether it has a single lane.
- `shops` lists the tenants of the mall, one entry for each stretch of wall that faces a street or walk: the number of the building, the name, the kind of business and the two ends of the stretch. The name is empty where the map has none. Interior walls and walls without a walk or street within 13 m have no entry.
