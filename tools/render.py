# Studio product renders of the Aurora One headphones (fictional). blender -b -P headphones.py -- <mode> <outdir>
import bpy, bmesh, math, os, sys
from mathutils import Vector

MODE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def srgb(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)

# ---------------- materials ----------------
def material(name, color, metallic=0, rough=.5, bump=None, coat=0, aniso=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Anisotropic'].default_value = aniso
    if bump:
        kind, scale, strength, dist = bump
        tc = nt.nodes.new('ShaderNodeTexCoord')
        tex = nt.nodes.new('ShaderNodeTexVoronoi' if kind == 'leather' else 'ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = scale
        nt.links.new(tc.outputs['Object'], tex.inputs['Vector'])
        bn = nt.nodes.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = strength; bn.inputs['Distance'].default_value = dist
        nt.links.new(tex.outputs['Distance' if kind == 'leather' else 'Fac'], bn.inputs['Height'])
        nt.links.new(bn.outputs['Normal'], b.inputs['Normal'])
    return m

COLOURS = {  # shell, leather
    'midnight': ('#48577d', '#232838'), 'sand': ('#d9cbb4', '#c3b199'),
    'ember': ('#b8472f', '#4a2119'), 'forest': ('#38604f', '#1d2f28')}
shell = material('shell', COLOURS['midnight'][0], 1, .36, ('noise', 260, .25, .004))
cap = material('cap', COLOURS['midnight'][0], 1, .34, ('noise', 140, .12, .004), aniso=.55)
leather = material('leather', COLOURS['midnight'][1], 0, .46, ('leather', 75, .3, .012))
chrome = material('chrome', '#d7dbe2', 1, .16)
fabric = material('fabric', '#0d0e12', 0, .9, ('noise', 190, .8, .02))
rubber = material('rubber', '#101116', 0, .6)
thread = material('thread', '#8b93a8', 0, .55)
copper = material('copper', '#c98a55', 1, .3)
badge = material('badge', '#cfd5e2', .55, .55)

def colour(name):
    s, l = COLOURS[name]
    for m, h in ((shell, s), (cap, s), (leather, l)):
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb(h)

# ---------------- geometry helpers ----------------
def mesh(name, verts, faces, mat, parent=None, sub=0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.parent = parent
    if sub:
        md = o.modifiers.new('sub', 'SUBSURF'); md.levels = md.render_levels = sub
    return o

def superellipse(t, a, b, n):
    c, s = math.cos(t), math.sin(t)
    return a * math.copysign(abs(c) ** (2 / n), c), b * math.copysign(abs(s) ** (2 / n), s)

OW, OH = 1.0, 1.24  # ear cup half width (y) and half height (z)

def lathe(name, profile, mat, parent, seg=128, n=2.35):
    """profile: list of (radius factor, x). Revolved around X with an oval, slightly squared outline."""
    verts, faces = [], []
    for i in range(seg):
        y, z = superellipse(2 * math.pi * i / seg, OW, OH, n)
        verts += [(x, y * r, z * r) for r, x in profile]
    k = len(profile)
    for i in range(seg):
        for j in range(k - 1):
            a, b = i * k + j, ((i + 1) % seg) * k + j
            faces.append((a, b, b + 1, a + 1))
    return mesh(name, verts, faces, mat, parent)

def ring(name, ry, rz, x, section, mat, parent, seg=160, csec=48, n=2.35):
    """Oval ring with a superellipse cross-section (cushions, trims)."""
    wa, wb, wn = section  # radial half width, depth half width, squareness
    verts, faces = [], []
    for i in range(seg):
        t = 2 * math.pi * i / seg
        y, z = superellipse(t, ry, rz, n)
        d = Vector((0, y / ry ** 2, z / rz ** 2)).normalized()
        for j in range(csec):
            u, v = superellipse(2 * math.pi * j / csec, wa, wb, wn)
            p = Vector((x + v, y, z)) + d * u
            verts.append(tuple(p))
    for i in range(seg):
        for j in range(csec):
            a, b = i * csec + j, ((i + 1) % seg) * csec + j
            a2, b2 = i * csec + (j + 1) % csec, ((i + 1) % seg) * csec + (j + 1) % csec
            faces.append((a, b, b2, a2))
    return mesh(name, verts, faces, mat, parent)

def sweep(name, path, section, mat, parent=None, csec=40, up=Vector((0, 1, 0))):
    """path: points; section(t) -> (half width along `up`, half thickness, squareness). Capped."""
    verts, faces = [], []
    N = len(path)
    for i, p in enumerate(path):
        tang = (path[min(i + 1, N - 1)] - path[max(i - 1, 0)]).normalized()
        side = (up - tang * up.dot(tang)).normalized()
        nor = tang.cross(side).normalized()
        a, b, n = section(i / (N - 1))
        for j in range(csec):
            u, v = superellipse(2 * math.pi * j / csec, a, b, n)
            verts.append(tuple(p + side * u + nor * v))
    for i in range(N - 1):
        for j in range(csec):
            a, b = i * csec + j, i * csec + (j + 1) % csec
            faces.append((a, b, b + csec, a + csec))
    faces.append(tuple(range(csec))[::-1]); faces.append(tuple(range((N - 1) * csec, N * csec)))
    return mesh(name, verts, faces, mat, parent)

def cylinder(name, r, depth, loc, axis, mat, parent, bevel=.02):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=64, radius1=r, radius2=r, depth=depth)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.parent = parent; o.location = loc
    if axis == 'x': o.rotation_euler.y = math.pi / 2
    if axis == 'y': o.rotation_euler.x = math.pi / 2
    md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = 4; md.limit_method = 'ANGLE'
    o.modifiers.new('wn', 'WEIGHTED_NORMAL')
    return o

def empty(name, parent=None):
    o = bpy.data.objects.new(name, None); scene.collection.objects.link(o); o.parent = parent; return o

# ---------------- model ----------------
root = empty('root')
parts = []  # (object, explode offset)
CUP_X, CUP_Z = 2.02, -1.55

for s in (-1, 1):
    cup = empty(f'cup{s}', root); cup.location = (s * CUP_X, 0, CUP_Z); cup.rotation_euler.y = s * math.radians(5)
    # everything below is built facing +x (outward) and mirrored by scale
    g = empty(f'g{s}', cup); g.scale.x = s
    body = lathe('shell', [(.70, -.20), (.90, -.21), (.975, -.17), (1.0, -.06), (1.0, .22), (.985, .34), (.945, .42), (.88, .465), (.83, .47)], shell, g)
    trim = ring('trim', OW * .825, OH * .825, .465, (.022, .022, 2), chrome, g, csec=20)
    face = lathe('cap', [(.805, .43), (.795, .475), (.75, .5), (.5, .525), (.25, .538), (.001, .542)], cap, g)
    seam = ring('seam', OW * .995, OH * .995, .02, (.012, .012, 2), rubber, g, csec=12)
    plate = lathe('plate', [(.93, -.19), (.90, -.27), (.55, -.28), (.001, -.28)], rubber, g)
    cush = ring('cushion', OW * .70, OH * .73, -.50, (.285, .27, 2.7), leather, g)
    stitch = ring('stitch', OW * .925, OH * .935, -.50, (.009, .009, 2), thread, g, csec=8)
    mesh_disc = lathe('mesh', [(.47, -.36), (.40, -.38), (.2, -.40), (.001, -.405)], fabric, g)
    mics = [cylinder('mic', .035, .05, (.43, y, OH * .9), 'x', rubber, g, .008) for y in (-.14, .14)]
    mics[0].location = (.2, -.1, OH * .995); mics[1].location = (.2, .1, OH * .995)
    for m in mics: m.rotation_euler = (0, 0, 0); m.scale = (1, 1, .5)
    dial = cylinder('dial', .105, .1, (.14, 0, -OH * .99), 'z', chrome, g, .025)
    cu = bpy.data.curves.new('logo', 'FONT'); cu.body = 'AURORA'; cu.size = .25; cu.space_character = 1.35
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .004; cu.materials.append(badge)
    logo = bpy.data.objects.new('logo', cu); scene.collection.objects.link(logo); logo.parent = g
    logo.location = (.546, 0, 0); logo.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    if s < 0: logo.scale.x = -1
    magnet = cylinder('magnet', .36, .16, (-.2, 0, 0), 'x', chrome, g, .04)
    coil = ring('coil', .40, .46, -.315, (.045, .025, 3), copper, g, csec=24, n=2)
    dome = lathe('dome', [(.34, -.29), (.25, -.32), (.12, -.34), (.001, -.345)], cap, g, n=2)
    parts += [(magnet, (-.45, 0, 0)), (coil, (-.62, 0, 0)), (dome, (-.72, 0, 0)), (logo, (.95, 0, 0))]
    parts += [(face, (.95 * 1, 0, 0)), (trim, (.66, 0, 0)), (body, (.28, 0, 0)), (seam, (.28, 0, 0)), (plate, (-.3, 0, 0)), (mesh_disc, (-.9, 0, 0)), (cush, (-1.2, 0, 0)), (stitch, (-1.2, 0, 0))]
    parts += [(o, (.28, 0, 0)) for o in mics + [dial]]
    # pivots and fork
    fork_pts = [Vector((.08, math.sin(a) * OW * 1.12, math.cos(a) * OH * 1.09)) for a in [(-1 + 2 * i / 60) * math.radians(78) for i in range(61)]]
    fork = sweep('fork', fork_pts, lambda t: (.085, .045 + .02 * math.sin(math.pi * t), 3.2), cap, g, up=Vector((1, 0, 0)))
    pins = [cylinder('pin', .11, .2, (.08, k * OW * 1.04, OH * .235), 'y', chrome, g, .03) for k in (-1, 1)]
    hub = cylinder('hub', .15, .2, (.08, 0, OH * 1.13), 'z', cap, g, .04)
    parts += [(o, (.05, 0, .42)) for o in [fork, hub] + pins]

# headband: stems, frame and padded cushion
HX, HZ, TOP = CUP_X - .02, CUP_Z + OH * 1.2 + .5, 2.15
def arc(t, inset=0.0):
    a = math.pi * (1 - t)
    x, z = superellipse(a, HX - inset, TOP - inset, 2.25)
    return Vector((x + (.08 if x > 0 else -.08) * 0, 0, HZ + z))
for s in (-1, 1):
    rod_pts = [Vector((s * (CUP_X + .09 + .0), 0, CUP_Z + OH * 1.16 + i / 20 * (HZ - (CUP_Z + OH * 1.16)))) for i in range(21)]
    rod_pts = [Vector((s * (CUP_X + .09 - (.11 * i / 20)), 0, p.z)) for i, p in enumerate(rod_pts)]
    rod = sweep('rod', rod_pts, lambda t: (.1, .045, 3), chrome, root)
    sleeve = sweep('sleeve', rod_pts[13:], lambda t: (.135, .075, 3.2), cap, root)
    parts += [(rod, (s * 1.0, 0, .75)), (sleeve, (s * .9, 0, 1.0))]
frame = sweep('frame', [arc(i / 160) for i in range(161)], lambda t: (.135, .06, 3.4), cap, root)
pad_pts = [arc(.14 + .72 * i / 120, .17) for i in range(121)]
taper = lambda t: min(1, math.sin(math.pi * min(max(t, .001), .999)) * 3.2) ** .5
pad = sweep('pad', pad_pts, lambda t: (.19 * (.55 + .45 * taper(t)), .115 * (.25 + .75 * taper(t)), 2.6), leather, root, csec=48)
stitches = []
for k in (-1, 1):
    for i in range(5, 112, 3):
        a, b = pad_pts[i], pad_pts[i + 2]
        stitches.append(sweep('st', [a + Vector((0, k * .187, 0)), b + Vector((0, k * .187, 0))], lambda t: (.007, .007, 2), thread, root, csec=8))
parts += [(frame, (0, 0, 1.35)), (pad, (0, 0, .55))] + [(o, (0, 0, .55)) for o in stitches]
base_loc = {o: o.location.copy() for o, _ in parts}

cups = [(o, o.location.x) for o in root.children if o.name.startswith('cup')]
def explode(k):
    for o, off in parts: o.location = base_loc[o] + Vector(off) * k
    # the two sides drift apart so the inner layers never collide
    for o, x in cups: o.location.x = x + math.copysign(1.25 * k, x)

# ---------------- studio ----------------
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
nt = world.node_tree; bg = nt.nodes['Background']
hdri = os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', 'studio.exr')
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(hdri)
nt.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = .35

def look(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()

def area(name, loc, energy, size, size_y=None, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.color = color; l.size = size
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    o = bpy.data.objects.new(name, l); scene.collection.objects.link(o); o.location = loc; look(o, (0, 0, 0)); return o

area('key', (-6, -7, 6), 750, 5)
area('fill', (8, -4, 0), 160, 6)
area('stripL', (-7, 2, 1), 500, .6, 7, (.72, .82, 1))
area('stripR', (6.5, 4, 2), 750, .6, 7, (1, .86, .74))
area('top', (0, 1, 7.5), 420, 4)

cam_data = bpy.data.cameras.new('c'); cam_data.lens = 85
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam

def view(yaw, pitch, dist=19, target=(0, 0, -.15), lens=85, dof=None):
    y, p = math.radians(yaw), math.radians(pitch)
    t = Vector(target)
    cam.location = t + Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * dist
    look(cam, t); cam_data.lens = lens
    cam_data.dof.use_dof = dof is not None
    if dof: cam_data.dof.focus_distance = (cam.location - Vector(dof[0])).length; cam_data.dof.aperture_fstop = dof[1]

scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'METAL'
scene.cycles.device = 'GPU'
scene.cycles.use_adaptive_sampling = True; scene.cycles.adaptive_threshold = .02
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.render.use_persistent_data = True

def render(name, w, h, samples):
    path = os.path.join(OUT, name + '.png')
    if os.path.exists(path): return
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.cycles.samples = samples; scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)

HERO = dict(yaw=32, pitch=7, dist=20)
if MODE == 'test':
    view(**HERO); render('test-hero', 900, 900, 48)
    view(-62, 4, 17); render('test-side', 700, 700, 32)
    explode(1); view(18, 14, 33); render('test-explode', 900, 700, 32)
else:
    for c in COLOURS:
        colour(c); view(**HERO); render(f'hero-{c}', 1600, 1600, 128)
    colour('midnight')
    view(48, 22, 11, (2.0, -.3, -1.4), 110, ((2.4, -.5, -1.2), .35)); render('detail-cap', 1600, 1200, 160)
    view(-52, 14, 11, (1.6, 0, -1.5), 100, ((1.4, -.6, -1.4), .35)); render('detail-cushion', 1600, 1200, 160)
    view(14, 34, 11.5, (.3, 0, 2.0), 105, ((0, -.2, 2.2), .35)); render('detail-band', 1600, 1200, 160)
    for i in range(36):
        view(32 + i * 10, 7, 20); render(f'spin-{i:02d}', 1100, 1100, 56)
    for i in range(30):
        k = i / 29; e = k * k * (3 - 2 * k)
        explode(e); view(32 - 14 * e, 7 + 7 * e, 20 + 13 * e, (0, 0, -.15 + .25 * e)); render(f'explode-{i:02d}', 1400, 1100, 56)
