# Public rooms near Memorial Union

Walk up to the street entrance and press Enter. The same control returns
you to the street. Direct links accept the slug in the second column as
the value of `?inside=`. These are representative public spaces. Adjacencies,
dimensions and streets seen from inside are approximations. The rooms
compress circulation and do not reproduce all floors or private offices.

| Building | Slug | Evidence and interpretation |
| --- | --- | --- |
| Memorial Library | memorial-library | The library's [reading room plans](https://www.library.wisc.edu/memorial/spaces/study-places/reading-rooms/) and [West Corridor photos](https://www.library.wisc.edu/memorial/spaces/study-places/west-corridor/) inform the lounge furniture, stacks and approach to 112. |
| Wisconsin Historical Society | historical | [Reading room photographs](https://wisconsinhistory.org/visit/visit-library-archives/) show the tall windows, pale columns, patterned ceiling, long reading tables and green lamps. The lobby connects directly to the reading room in the game. |
| Pyle Center | pyle | [UW Conferences and Events](https://uwconferencesevents.wisc.edu/venues/pyle-center/) shows carpet, fireplace, grouped seating and round tables in the lounges. |
| Below Alumni Center | one-alumni | [One Alumni Place](https://www.alumnipark.com/visit/one-alumni-place/) documents the welcome center and glass exterior. The desk and red lounge are estimates. |
| Science Hall | science-hall | [Geography's building history and historical stair photo](https://geography.wisc.edu/history-of-science-hall/) informed the floor tile, columns, metal balusters and stairs to the landing. |
| Radio Hall | radio-hall | The lobby and recording booth are illustrative, based on the building's [broadcasting role](https://www.wpr.org/about). No current studio layout was verified. |
| Water Science and Engineering Laboratory | water-science | A public viewing gallery illustrates the [water research program](https://engineering.wisc.edu/departments/civil-environmental-engineering/research/water-resources-engineering-science/). The room and equipment are estimates. |
| Education Building | education | The [school overview](https://education.wisc.edu/about/) identifies the building. Furniture and arrangement of the commons are estimates. |

The street coordinates come from the game's campus mesh. The existing
Union, College Library and Red Gym interiors keep their room numbers.
The eight new interiors use 9–16, leaving 8 available for Morgridge.
Only the selected interior's light file loads on entry. Photos are not
distributed. Run `node scripts/bake-neighbors.mjs` after geometry changes,
optionally followed by the slugs to rebuild. Verify with
`node tests/union-neighbors.mjs`.

## Browser views

![Education and Historical Society, Memorial Library and One Alumni Place, Pyle Center and Radio Hall, Science Hall and Water Science](union-neighbors.jpg)

Rebuild the reading room shafts and lamp shades with `blender -b -P scripts/reading-room.py` before baking the historical interior. [Science Hall landing](science-landing.jpg)
