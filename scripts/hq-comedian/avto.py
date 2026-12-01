# The HQ comedian: a fictional grumpy ex-footballer in a flat cap, built from simple shapes, standing, with a microphone.
# Renders his animations as sprite strips (frames side by side) for the HQ home page:
#   idle (1 frame) · talk (8, a loop) · punch (1: the deadpan shrug after a punchline) · laugh (6, a loop)
#   speak (16: four gesture moments x four mouth openings, picked by how loud his recorded voice is)
# Usage: Blender -b -P avto.py -- <out dir> [frame width, default 420] [only: idle|talk|punch|laugh|speak] [save.blend]
import bpy, sys, math, os
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
W = int(argv[1]) if len(argv) > 1 else 420
H = int(W * 4 / 3)
ONLY = argv[2] if len(argv) > 2 and argv[2] != '-' else None
SAVE = argv[3] if len(argv) > 3 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, color, rough=0.55, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metallic
    return m

SKIN = mat('skin', (0.80, 0.52, 0.40), 0.5)
SKIN_D = mat('skin_dark', (0.62, 0.38, 0.30), 0.6)
STUBBLE = mat('stubble', (0.52, 0.40, 0.36), 0.75)
HAIR = mat('hair', (0.32, 0.31, 0.31), 0.8)
BROW = mat('brow', (0.06, 0.05, 0.05), 0.85)
WHITE = mat('white', (0.93, 0.93, 0.90), 0.3)
PUPIL = mat('pupil', (0.02, 0.015, 0.01), 0.2)
MOUTH = mat('mouth', (0.10, 0.02, 0.02), 0.6)
TEETH = mat('teeth', (0.88, 0.84, 0.70), 0.4)
JACKET = mat('jacket', (0.05, 0.12, 0.30), 0.65)
PANTS = mat('pants', (0.035, 0.07, 0.17), 0.7)
STRIPE = mat('stripe', (0.92, 0.92, 0.90), 0.6)
SHIRT = mat('shirt', (0.75, 0.73, 0.68), 0.7)
CAP = mat('cap', (0.23, 0.20, 0.17), 0.9)
SHOE = mat('shoe', (0.80, 0.78, 0.72), 0.6)
SOLE = mat('sole', (0.10, 0.10, 0.11), 0.8)
MIC_B = mat('mic_body', (0.03, 0.03, 0.035), 0.35, 0.6)
MIC_H = mat('mic_head', (0.55, 0.56, 0.58), 0.3, 0.9)
GOLD = mat('gold', (0.90, 0.62, 0.15), 0.3, 1.0)

GROUPS = {'legs': [], 'upper': [], 'head': []}
CUR = ['upper']

def keep(o, m, sub):
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    if sub:
        mod = o.modifiers.new('sub', 'SUBSURF')
        mod.levels = sub
        mod.render_levels = sub
    GROUPS[CUR[0]].append(o)
    return o

def ball(name, loc, scale, m, rot=(0, 0, 0), sub=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=loc, rotation=[math.radians(a) for a in rot])
    o = bpy.context.object
    o.name = name
    o.scale = scale
    return keep(o, m, sub)

def tube(name, a, b, r, m, r2=None):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object
    o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return keep(o, m, 0)

def torus(name, loc, R, r, m, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, major_segments=40, minor_segments=14)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    return keep(o, m, 0)

def lerp(a, b, t):
    return Vector(a) * (1 - t) + Vector(b) * t

HZ = 1.62  # head centre height

# Where his hands can be. Right hand (the viewer's left) holds the microphone.
MIC_LOW = dict(hand=(-0.40, -0.52, 0.74), elbow=(-0.80, -0.18, 0.52))
MIC_HIGH = dict(hand=(-0.36, -0.56, 0.93), elbow=(-0.80, -0.22, 0.56))
L_DOWN = dict(hand=(0.56, -0.46, 0.48), elbow=(0.88, -0.06, 0.50))
L_LOW = dict(hand=(0.82, -0.44, 0.70), elbow=(0.90, -0.06, 0.52))
L_HIGH = dict(hand=(0.92, -0.48, 1.08), elbow=(0.92, -0.12, 0.62))
L_SHRUG = dict(hand=(0.92, -0.44, 1.00), elbow=(0.88, -0.12, 0.60))
L_BELLY = dict(hand=(0.34, -0.52, 0.50), elbow=(0.86, -0.12, 0.44))

def pose(mouth=0.0, wide=0.0, smile=0.0, frown=1.0, lid=0.048, brow=(-24, -24), brow_up=(0.0, 0.0), mic=0.15,
         left=L_DOWN, palm=False, palm_up=False, head_tilt=0.0, head_dz=0.0, upper_dz=0.0, shoulders=0.0):
    return locals()

def build(P):
    for k in GROUPS:
        GROUPS[k] = []
    # ── legs: tracksuit bottoms and old white trainers ──
    CUR[0] = 'legs'
    for s in (-1, 1):
        tube(f'leg{s}', (s * 0.27, 0.02, 0.16), (s * 0.29, 0.0, -0.60), 0.25, PANTS, 0.17)
        tube(f'leg_stripe{s}', (s * 0.50, 0.01, 0.10), (s * 0.455, -0.005, -0.58), 0.016, STRIPE)
        ball(f'ankle{s}', (s * 0.29, 0.0, -0.60), (0.175, 0.175, 0.10), PANTS)
        ball(f'sole{s}', (s * 0.31, -0.14, -0.765), (0.215, 0.36, 0.07), SOLE, rot=(0, 0, s * -8))
        ball(f'shoe{s}', (s * 0.31, -0.13, -0.70), (0.205, 0.34, 0.125), SHOE, rot=(0, 0, s * -8))
        ball(f'toe{s}', (s * 0.325, -0.36, -0.71), (0.17, 0.15, 0.10), SHOE, rot=(0, 0, s * -8))

    # ── body: an old club tracksuit top, zipped halfway over a grey shirt ──
    CUR[0] = 'upper'
    ball('hips', (0, 0.02, 0.22), (0.56, 0.42, 0.34), PANTS, sub=2)
    ball('torso', (0, 0.02, 0.62), (0.70, 0.46, 0.66), JACKET, sub=2)
    ball('belly', (0, -0.10, 0.50), (0.56, 0.40, 0.46), JACKET, sub=2)
    torus('hem', (0, -0.02, 0.21), 0.52, 0.05, STRIPE, scale=(1.02, 0.80, 1.0))
    ball('shirt', (0, -0.235, 0.98), (0.20, 0.20, 0.26), SHIRT)
    torus('collar', (0, 0.0, 1.17), 0.27, 0.085, JACKET, scale=(1.05, 1.0, 1.0))
    tube('zip', (0, -0.512, 0.34), (0, -0.452, 0.86), 0.013, STRIPE)
    ball('zip_pull', (0, -0.455, 0.86), (0.028, 0.02, 0.04), GOLD)
    ball('neck', (0, 0.02, 1.20), (0.22, 0.20, 0.16), SKIN)
    sh = P['shoulders']
    for s in (-1, 1):
        ball(f'shoulder{s}', (s * 0.60, 0.02, 0.98 + sh), (0.24, 0.24, 0.24), JACKET)
        tube(f'shoulder_stripe{s}', (s * 0.50, -0.10, 1.19 + sh), (s * 0.79, -0.06, 0.93 + sh), 0.018, STRIPE)

    def arm(side, elbow, hand):
        elbow, hand = Vector(elbow), Vector(hand)
        tube(f'upper{side}', (side * 0.66, 0.0, 0.98 + sh), elbow, 0.165, JACKET, 0.14)
        ball(f'elbow{side}', elbow, (0.145, 0.145, 0.145), JACKET)
        wrist = hand + (elbow - hand).normalized() * 0.05
        tube(f'fore{side}', elbow, wrist, 0.14, JACKET, 0.105)
        ball(f'cuff{side}', hand + (elbow - hand).normalized() * 0.07, (0.118, 0.118, 0.118), STRIPE)

    # right hand and the microphone
    t = P['mic']
    hr = lerp(MIC_LOW['hand'], MIC_HIGH['hand'], t)
    arm(-1, lerp(MIC_LOW['elbow'], MIC_HIGH['elbow'], t), hr)
    ball('fist_r', hr, (0.125, 0.115, 0.125), SKIN)
    base = hr + Vector((0.015, 0.0, -0.13))
    top = hr + lerp((0.07, -0.03, 0.17), (0.10, 0.03, 0.17), t)
    d = (top - base).normalized()
    tube('mic_handle', base, top, 0.042, MIC_B, 0.05)
    ball('mic_ring', top + d * 0.01, (0.062, 0.062, 0.062), GOLD)
    ball('mic_head', top + d * 0.10, (0.098, 0.098, 0.108), MIC_H)

    # left hand: a fist, or an open palm when he gestures
    hl = Vector(P['left']['hand'])
    arm(1, P['left']['elbow'], hl)
    if P['palm']:
        up = P['palm_up']
        ball('palm', hl, (0.14, 0.12, 0.05) if up else (0.06, 0.12, 0.15), SKIN, rot=(10, -25, 0) if up else (0, 0, -20))
        for i in range(4):
            if up:
                ball(f'finger{i}', hl + Vector((0.10 + 0.012 * i, -0.075 + 0.05 * i, 0.03 + 0.012 * i)), (0.085, 0.028, 0.028), SKIN, rot=(0, -30, 8 * i - 12))
            else:
                ball(f'finger{i}', hl + Vector((0.03, -0.075 + 0.05 * i, 0.13 + 0.01 * (1.5 - abs(i - 1.5)))), (0.028, 0.028, 0.085), SKIN, rot=(8 * i - 12, 10, 0))
        ball('thumb', hl + (Vector((-0.02, -0.125, 0.035)) if up else Vector((0.0, -0.13, 0.02))), (0.03, 0.07, 0.028), SKIN, rot=(0, 0, 20))
    else:
        ball('hand_l', hl, (0.12, 0.115, 0.12), SKIN)

    # ── head ──
    CUR[0] = 'head'
    ball('head', (0, 0, HZ), (0.50, 0.48, 0.52), SKIN, sub=2)
    ball('jaw', (0, -0.03, HZ - 0.20), (0.47, 0.44, 0.36), SKIN, sub=2)
    ball('stubble', (0, -0.035, HZ - 0.235), (0.468, 0.44, 0.335), STUBBLE, sub=2)
    ball('chin2', (0, -0.14, HZ - 0.50), (0.26, 0.22, 0.12), STUBBLE)
    for s in (-1, 1):
        ball(f'ear{s}', (s * 0.50, 0.05, HZ - 0.02), (0.07, 0.10, 0.14), SKIN)
        ball(f'ear_in{s}', (s * 0.525, 0.02, HZ - 0.02), (0.035, 0.06, 0.09), SKIN_D)
        ball(f'hair{s}', (s * 0.44, 0.14, HZ + 0.10), (0.13, 0.26, 0.20), HAIR)
    ball('hair_back', (0, 0.36, HZ + 0.05), (0.40, 0.18, 0.26), HAIR)
    ball('nose', (0, -0.50, HZ - 0.06), (0.125, 0.15, 0.17), SKIN_D)
    ball('nose_bridge', (0, -0.455, HZ + 0.07), (0.07, 0.08, 0.14), SKIN)
    for s in (-1, 1):
        ball(f'nostril{s}', (s * 0.085, -0.475, HZ - 0.12), (0.07, 0.08, 0.075), SKIN_D)

    lid = P['lid']
    for i, s in enumerate((-1, 1)):
        ex, ey, ez = s * 0.19, -0.405, HZ + 0.10
        if lid <= 0.0:  # eyes shut: he is laughing
            ball(f'shut{s}', (ex, ey - 0.012, ez - 0.005), (0.10, 0.07, 0.07), SKIN_D)
            ball(f'lash{s}', (ex, ey - 0.066, ez - 0.012), (0.085, 0.02, 0.014), BROW, rot=(0, s * 12, 0))
        else:
            ball(f'eye{s}', (ex, ey, ez), (0.092, 0.07, 0.078), WHITE)
            ball(f'pupil{s}', (ex - s * 0.015, ey - 0.058, ez - 0.004), (0.040, 0.022, 0.042), PUPIL)
            ball(f'lid{s}', (ex, ey + 0.002, ez + lid), (0.108, 0.088, 0.072), SKIN_D, rot=(0, s * -10, 0))
        ball(f'bag{s}', (ex, ey + 0.010, ez - 0.088), (0.105, 0.072, 0.045), SKIN_D)
        ball(f'brow{s}', (s * 0.20, -0.455, HZ + 0.235 + P['brow_up'][i]), (0.155, 0.055, 0.058), BROW, rot=(0, s * P['brow'][i], s * -12))
    ball('brow_mid', (0, -0.485, HZ + 0.175 + min(P['brow_up']) * 0.6), (0.07, 0.045, 0.04), BROW)

    sm = P['smile']
    for s in (-1, 1):
        ball(f'tache{s}', (s * 0.115, -0.475, HZ - 0.225 + sm * 0.012), (0.15, 0.075, 0.068), HAIR, rot=(0, s * (24 - sm * 16), s * -10))
        ball(f'tache_tip{s}', (s * 0.235, -0.435, HZ - 0.285 + sm * 0.05), (0.06, 0.05, 0.075), HAIR, rot=(0, s * 30, 0))
        if sm:
            ball(f'cheek{s}', (s * 0.30, -0.36, HZ - 0.10), (0.13, 0.10, 0.10), SKIN_D)

    o, wide = P['mouth'], P['wide']
    if o > 0.05:
        mw = 0.10 + 0.075 * wide
        ball('mouth', (0, -0.432, HZ - 0.315 - 0.04 * o), (mw, 0.06, 0.025 + 0.07 * o), MOUTH)
        if o > 0.35:
            ball('teeth', (0, -0.452, HZ - 0.298), (mw * 0.78, 0.03, 0.022 + 0.014 * wide), TEETH)
        if wide:
            for s in (-1, 1):
                ball(f'grin{s}', (s * (mw - 0.005), -0.425, HZ - 0.292), (0.05, 0.045, 0.04), MOUTH, rot=(0, s * -35, 0))
        ball('lip', (0, -0.455, HZ - 0.36 - 0.085 * o), (mw + 0.005, 0.045, 0.03), SKIN_D)
    elif P['frown'] > 0.5:
        ball('lip', (0, -0.455, HZ - 0.352), (0.105, 0.045, 0.028), SKIN_D)
        for s in (-1, 1):
            ball(f'frown{s}', (s * 0.105, -0.44, HZ - 0.372), (0.035, 0.03, 0.02), MOUTH, rot=(0, s * 35, 0))
    else:  # a flat line, a little crooked: the stare after a punchline
        ball('mouth', (0.02, -0.455, HZ - 0.335), (0.10, 0.03, 0.016), MOUTH, rot=(0, -8, 0))
        ball('lip', (0.015, -0.452, HZ - 0.368), (0.105, 0.045, 0.026), SKIN_D, rot=(0, -8, 0))

    ball('cap', (0, -0.02, HZ + 0.38), (0.55, 0.56, 0.20), CAP, rot=(-9, 0, 0), sub=2)
    ball('cap_top', (0, 0.06, HZ + 0.44), (0.50, 0.48, 0.15), CAP, rot=(-9, 0, 0), sub=2)
    ball('peak', (0, -0.47, HZ + 0.285), (0.34, 0.24, 0.035), CAP, rot=(-14, 0, 0), sub=2)
    ball('cap_button', (0, 0.06, HZ + 0.585), (0.04, 0.04, 0.02), CAP)

    # ── move the head on the neck, and the whole upper body on the legs ──
    bpy.context.view_layer.update()
    def group(name, pivot, objs):
        e = bpy.data.objects.new(name, None)
        scene.collection.objects.link(e)
        e.location = pivot
        bpy.context.view_layer.update()
        for ob in objs:
            ob.parent = e
            ob.matrix_parent_inverse = e.matrix_world.inverted()
        return e
    head = group('head_pivot', (0, 0.05, 1.22), GROUPS['head'])
    upper = group('upper_pivot', (0, 0, 0.1), GROUPS['upper'] + [head])
    head.rotation_euler = (math.radians(-P['head_tilt']), 0, 0)
    head.location.z += P['head_dz']
    upper.location.z += P['upper_dz']

def clear():
    for o in list(bpy.data.objects):
        if o.type in ('MESH', 'EMPTY'):
            bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        if not m.users:
            bpy.data.meshes.remove(m)

# ── the animations ──
def talk(i, n=8):
    a = 2 * math.pi * i / n
    g = 0.5 - 0.5 * math.cos(a)                       # the free hand goes up and comes back once a loop
    m = [0.15, 0.85, 0.45, 1.0, 0.25, 0.75, 0.10, 0.60][i]  # the mouth: two syllables a second
    left = dict(hand=lerp(L_LOW['hand'], L_HIGH['hand'], g), elbow=lerp(L_LOW['elbow'], L_HIGH['elbow'], g))
    return pose(mouth=m, frown=0, mic=1.0, left=left, palm=True, head_dz=0.012 * math.sin(2 * a), head_tilt=-2 + 3 * math.sin(a),
                brow=(-24 + 6 * g, -24 + 6 * g), brow_up=(0.02 * g, 0.02 * g), upper_dz=0.008 * math.sin(a))

def speak(g, m):
    # For a recorded voice: four moments of the gesture, each with the mouth shut, a little open, open and wide,
    # so the page can open his mouth as loud as the recording is. Frame number = gesture * 4 + mouth.
    up = [0.15, 0.5, 0.85, 0.5][g]
    left = dict(hand=lerp(L_LOW['hand'], L_HIGH['hand'], up), elbow=lerp(L_LOW['elbow'], L_HIGH['elbow'], up))
    return pose(mouth=[0.0, 0.3, 0.65, 1.0][m], frown=0, mic=1.0, left=left, palm=True, head_tilt=[-2, 0, 1.5, 0][g] + m * 0.6,
                head_dz=0.004 * m, brow=(-24 + 6 * up, -24 + 6 * up), brow_up=(0.02 * up + 0.006 * m, 0.02 * up + 0.006 * m))

def laugh(i, n=6):
    b = [0.0, 0.035, 0.055, 0.02, 0.0, 0.04][i]       # he shakes
    belly = dict(hand=Vector(L_BELLY['hand']) + Vector((0, 0, b * 0.6)), elbow=Vector(L_BELLY['elbow']) + Vector((0, 0, b)))
    return pose(mouth=[0.9, 1.0, 0.8, 1.0, 0.85, 1.0][i], wide=1.0, smile=1.0, frown=0, lid=0.0, brow=(14, 14), brow_up=(0.075, 0.075), mic=0.0,
                left=belly, head_tilt=12 + 110 * b, head_dz=b * 0.3, upper_dz=b, shoulders=0.03 + b * 0.8)

ANIMS = {
    'idle': [pose()],
    'talk': [talk(i) for i in range(8)],
    'punch': [pose(frown=0, lid=0.075, brow=(-24, 6), brow_up=(0.0, 0.085), left=L_SHRUG, palm=True, palm_up=True, shoulders=0.03, head_tilt=-3)],
    'laugh': [laugh(i) for i in range(6)],
    'speak': [speak(g, m) for g in range(4) for m in range(4)],
}

# ── camera and light: one spot from the front, a warm rim from behind ──
bpy.ops.object.camera_add(location=(0, -11.2, 0.86), rotation=(math.radians(89.3), 0, 0))
cam = bpy.context.object
cam.data.lens = 110
scene.camera = cam

def light(name, loc, energy, color, size, target=(0, 0, 0.9)):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy, d.color, d.size = energy, color, size
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

light('key', (-1.6, -4.2, 4.6), 420, (1.0, 0.95, 0.86), 2.0)
light('fill', (3.0, -3.4, 0.8), 70, (0.80, 0.88, 1.0), 3.0)
light('rim', (1.8, 2.8, 3.0), 420, (1.0, 0.70, 0.36), 1.5)
light('rim2', (-2.2, 2.6, 1.8), 200, (0.55, 0.72, 1.0), 1.5)
world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.20, 0.20, 0.23, 1)
scene.world = world

scene.render.engine = 'CYCLES'
scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'

os.makedirs(OUT, exist_ok=True)
saved = False
tmp = os.path.join(OUT, '.frames')
os.makedirs(tmp, exist_ok=True)
for name, frames in ANIMS.items():
    if ONLY and name != ONLY:
        continue
    strip = np.zeros((H, W * len(frames), 4), dtype=np.float32)
    for i, P in enumerate(frames):
        clear()
        build(P)
        if SAVE and not saved:  # the first frame that is rendered: idle, unless one animation was asked for
            bpy.ops.wm.save_as_mainfile(filepath=SAVE)
            saved = True
        scene.render.filepath = os.path.join(tmp, f'{name}{i}.png')
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(scene.render.filepath)
        px = np.empty(W * H * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        strip[:, i * W:(i + 1) * W, :] = px.reshape(H, W, 4)
        bpy.data.images.remove(img)
    sheet = bpy.data.images.new(name, W * len(frames), H, alpha=True)
    sheet.pixels.foreach_set(strip.ravel())
    sheet.filepath_raw = os.path.join(OUT, f'{name}.webp')
    sheet.file_format = 'WEBP'
    sheet.save(quality=88)
    print('SHEET', name, len(frames), sheet.filepath_raw)
