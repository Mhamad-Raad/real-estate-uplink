/**
 * A small made-up Pano2VR export for tests: two rooms, 288 px faces cut into 128 px tiles with a
 * 1 px overlap. Nothing in it comes from a real house.
 */
export const FIXTURE_FACTS = { faceSize: 288, tileSize: 128, overlap: 1 } as const;

const panorama = (id: string, title: string, hotspots: string) => `
  <panorama id="${id}">
    <input overlap="${String(FIXTURE_FACTS.overlap)}" leveltilesize="${String(FIXTURE_FACTS.tileSize)}"
      width="${String(FIXTURE_FACTS.faceSize)}" height="${String(FIXTURE_FACTS.faceSize)}"
      leveltileurl="tiles/${id}/cf_%c/l_%l/c_%x/tile_%y.jpg">
      <level width="${String(FIXTURE_FACTS.faceSize)}" height="${String(FIXTURE_FACTS.faceSize)}"/>
      <level width="${String(FIXTURE_FACTS.faceSize / 2)}" height="${String(FIXTURE_FACTS.faceSize / 2)}"/>
    </input>
    <view><start pan="-30" tilt="-10" fov="70"/></view>
    <userdata title="${title}" tags="Secret Studio" latitude="12.3456" longitude="65.4321" author="someone@example.com"/>
    <hotspots>${hotspots}</hotspots>
    <media><sound id="music"><source url="media/song.mp3"/></sound></media>
  </panorama>`;

export const FIXTURE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<tour start="node2">
  ${panorama(
    'node2',
    'Living Room / غرفة المعيشة',
    `<hotspot url="{node5}" pan="90" tilt="-5" skinid="ht_node" title="Bedroom"/>
     <hotspot url="" pan="10" tilt="0" skinid="ht_info" description="Call +964 750 000 0000 or someone@example.com"/>
     <hotspot url="{node9}" pan="0" tilt="0" skinid="ht_node"/>
     <hotspot url="{node2}" pan="0" tilt="0" skinid="ht_node"/>`,
  )}
  ${panorama('node5', 'Bedroom / غرفة النوم', `<hotspot url="{node2}" pan="-90" tilt="-5" skinid="ht_node"/>`)}
</tour>`;
