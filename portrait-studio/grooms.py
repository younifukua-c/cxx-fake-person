"""Build local preview curves from UE's installed editor groom attributes."""
import ctypes as ct
from pathlib import Path
import struct
import array
import random
import subprocess

ENGINE = Path('E:/Epic Games/UE_5.9/Engine')
ROOT = ENGINE / 'Plugins/MetaHuman/MetaHumanCharacter/Content/Optional/Grooms/GroomAssets'
OUTPUT = Path('E:/temp/Pineveil/Studio')


def attributes(asset):
    data = asset.read_bytes()
    # UE FCompressedBuffer, header and block table in network byte order.
    offset = data.index(bytes.fromhex('b7756362'))
    method, _, _, shift, count, size, length = struct.unpack_from('>4BIQQ', data, offset+8)
    if method != 3 or shift != 18 or size > 512*1024**2 or count != (size+2**shift-1) >> shift:
        raise ValueError('Unexpected groom data')
    library = ENGINE / 'Binaries/DotNET/AutomationTool/AutomationScripts/BuildGraph/net10.0/runtimes/win-x64/native/oo2core.dll'
    decompress = ct.CDLL(str(library)).OodleLZ_Decompress
    decompress.argtypes = [ct.c_void_p, ct.c_int64, ct.c_void_p, ct.c_int64, ct.c_int, ct.c_int, ct.c_int,
                           ct.c_void_p, ct.c_int64, ct.c_void_p, ct.c_void_p, ct.c_void_p, ct.c_int64, ct.c_int]
    decompress.restype = ct.c_int64
    cursor = offset+64+count*4
    out = bytearray()
    for n in struct.unpack_from('>'+str(count)+'I', data, offset+64):
        block = data[cursor:cursor+n]
        expected = min(1 << shift, size-len(out))
        if len(block) != n or n > expected:
            raise ValueError('Damaged groom')
        if n == expected:
            out.extend(block)
        else:
            dst = ct.create_string_buffer(expected)
            if decompress(block, n, dst, expected, 1, 0, 0, None, 0, None, None, None, 0, 3) != expected:
                raise ValueError('Incomplete groom')
            out.extend(dst.raw)
        cursor += n
    if cursor != offset+length or len(out) != size:
        raise ValueError('Wrong groom size')
    return out


STYLES = sorted(p.name for p in (ROOT / 'Hair').glob('Hair_*') if (p / (p.name+'.uasset')).is_file())


def curves(key):
    # FHairDescription has a position attribute for each point and a
    # vertexcount attribute for each strand. Ignore interpolation guides.
    raw = attributes(ROOT / 'Hair' / key / (key+'.uasset'))
    n, strands = struct.unpack_from('<2I', raw)

    def field(name, count, stride):
        start = raw.index(name+b'\0')+len(name)+29
        if struct.unpack_from('<II', raw, start-8) != (stride, count):
            raise ValueError('Unexpected '+name.decode()+' layout')
        return memoryview(raw)[start:start+count*stride]

    xyz = field(b'position', n, 12).cast('f')
    counts = field(b'vertexcount', strands, 4).cast('i')
    guides = field(b'groom_guide', strands, 4).cast('i') if b'groom_guide\0' in raw else None
    roots, idx = [], 0
    for i, length in enumerate(counts):
        if length > 1 and (guides is None or not guides[i]):
            roots.append((idx,length))
        idx += length
    if idx != n or len(roots)<1000:
        raise ValueError('Invalid point count')
    # Different reference heads have different heights. Align the scalp
    # crown and temple span, retaining all sampled relative strand bends.
    top = max(xyz[i*3+2] for i,k in roots)
    width = max(xyz[i*3] for i,k in roots) - min(xyz[i*3] for i,k in roots)
    count = min(len(roots),26000)
    out = array.array('h')
    for start, length in random.Random(177).sample(roots,count):
        steps = min(24,length)
        out.append(steps)
        for k in range(steps):
            j = 3*(start+round(k*(length-1)/(steps-1)))
            x,y,z = xyz[j:j+3]
            out.extend((round(x*167/width*32),round((198+(z-top)*168/width)*32),
                        round((y*10.86-18)*32)))
    result = OUTPUT / (key+'.strand')
    temp = result.with_suffix('.tmp')
    temp.write_bytes(struct.pack('<I',count)+out.tobytes())
    temp.replace(result)
    print(key, len(roots), count, round(top,1), round(width,1), flush=True)


if __name__ == '__main__':
    OUTPUT.mkdir(parents=True,exist_ok=True)
    tex = Path('Unreal/Saved/SkinStudies/ranger/MH_GuWeidong/Maps/Head_SRMF.png')
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(tex),'-frames:v','1','-lossless','1',
                    '-c:v','libwebp',str(OUTPUT/'head.webp')],check=True)
    for style in STYLES:
        if (OUTPUT / (style+'.strand')).exists():
            continue
        try:
            curves(style)
        except ValueError as e:
            print(style,e)
