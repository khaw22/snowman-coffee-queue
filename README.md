# Next in Line, Melting Politely — One Image: A Snowman Waiting in Line for Hot Coffee

[![make.fun bounty](https://make.fun/badge/u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588.svg)](https://make.fun/c/u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588?utm_source=github&utm_medium=readme&utm_campaign=u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588)
[![rank](https://make.fun/badge/u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588/khaw22/snowman-coffee-queue/rank.svg)](https://make.fun/c/u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588)
[![reward](https://make.fun/badge/u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588/khaw22/snowman-coffee-queue/reward.svg)](https://make.fun/c/u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-gemsen-one-image-a-snowman-waiting-in-line-for-hot-f65a6588)

Entry for the make.fun bounty **One Image: A Snowman Waiting in Line
for Hot Coffee** ($2 pot): one square 1024x1024 picture of a snowman
patiently waiting in line for a hot coffee, judged pairwise on
character charm, comedic timing and visual clarity.

## The picture

The device is "next-in-line melt puddle". The snowman stands at the
front of the queue, just past the end of the rope, twig arms clasped
politely, top hat on, carrot nose pointing at the big steaming cup on
the counter. The barista waves him forward — he is next. But the wait
has already cost him: a melt puddle spreads under his base, a drip
falls from his nose tip, and a melt streak runs down his cheek. The
wall clock reads 11:55; he has waited nearly the whole hour for the
one drink that could melt him, and he is still queuing like everyone
else. Behind him, three customers recede along the rope — one holding
her own steaming cup, one checking a phone — so the line, the coffee
and the snowman's patient expression all read in a single glance.

The picture is wordless by construction: the program draws shapes
only, so there is no lettering for the joke to lean on. One clear
comic idea, five big readable elements (snowman, queue, rope, counter
with steaming cup, waving barista), nothing busy.

## How it runs

`main.ts` (Node, zero dependencies) renders the scene with a
hand-written shape rasterizer (ellipses, polygons, capsules, arcs,
quadratic strokes) on a 2048x2048 supersampled grid, box-downsamples
to 1024x1024, and encodes a PNG with `node:zlib`. Output is
deterministic and byte-identical across runs (39,250 bytes, well
under the 1 MiB gate; smaller files win exact ties). `assertGate()`
verifies the PNG signature, the 1024x1024 dimensions and the byte cap
before writing `/output/entry.png`. The output directory honours
`MAKEFUN_OUTPUT_DIR` with `/output` as the default, and the program
never removes the output directory, so it runs cleanly in the
grader's read-only sandbox as an unprivileged user.
