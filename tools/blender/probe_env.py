# -*- coding: utf-8 -*-
# Blender env probe + pipeline smoke test (round 23 workflow). ASCII only (GBK-safe).
# Run: <blender>/blender.exe --background --factory-startup -t 6 --python tools/blender/probe_env.py -- <abs_outdir>
# Out: blender_probe.json, test_scene.blend, test_render_cycles.png, test_render_eevee.png
import bpy, sys, json, os, time, math, mathutils, bmesh

argv = sys.argv
outdir = os.path.abspath(argv[argv.index('--') + 1]) if '--' in argv else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'twin-workflow')
os.makedirs(outdir, exist_ok=True)
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
sc = bpy.context.scene
sc.world = bpy.data.worlds.new("World")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.9, 1.0)
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.9

coll = bpy.data.collections.new("TestCrane")
sc.collection.children.link(coll)

def link(ob):
    coll.objects.link(ob)
    sc.collection.objects.link(ob)
    return ob

def add_box(name, size, loc, mat):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=mathutils.Vector(size), verts=bm.verts); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); ob.location = loc; me.materials.append(mat); return link(ob)

def add_cyl(name, r, depth, loc, mat, rot=(0, 0, 0), segs=24):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=depth)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); ob.location = loc; ob.rotation_euler = rot
    me.materials.append(mat); return link(ob)

def mat(name, color, metal=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1.0); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    if emit is not None:
        b.inputs["Emission Color"].default_value = (*emit, 1.0); b.inputs["Emission Strength"].default_value = 2.0
    return m

m_girder = mat("girder_orange", (0.72, 0.42, 0.06), 0.6, 0.42)
m_dark = mat("endbeam_dark", (0.06, 0.07, 0.09), 0.7, 0.38)
m_steel = mat("steel", (0.35, 0.38, 0.42), 0.8, 0.35)
m_glass = mat("glass", (0.55, 0.70, 0.80), 0.0, 0.05)
m_lamp = mat("lamp", (1.0, 0.6, 0.25), emit=(1.0, 0.55, 0.2))

# 20 m span simplified double-girder bridge crane (same coordinate convention as the web scene)
for sx in (-0.9, 0.9):
    add_box("Girder", (0.34, 0.62, 20.0), (sx, 11.3, 0), m_girder)
for sz in (-9.7, 9.7):
    add_box("EndBeam", (2.14, 0.36, 0.5), (0, 10.5, sz), m_dark)
    for sx in (-0.9, 0.9):
        add_cyl("Wheel", 0.1, 0.1, (sx, 10.19, sz), m_steel, rot=(0, math.pi / 2, 0))
add_box("Hoist", (0.5, 0.4, 0.5), (0, 10.9, 0), m_dark)
for cx in (-0.9, -0.3, 0.3, 0.9):
    add_cyl("Cup", 0.07, 0.05, (cx, 8.0, 0), m_steel, segs=20)

add_box("Glass", (2.4, 0.012, 1.6), (0, 7.85, 0), m_glass)
add_box("Floor", (60, 0.1, 40), (0, -0.05, 0), mat("floor", (0.5, 0.52, 0.55), 0.0, 0.6))


cam_data = bpy.data.cameras.new("ProbeCam")
cam = bpy.data.objects.new("ProbeCam", cam_data)
link(cam)
cam_data.type = 'PERSP'
cam_data.lens = 26
cam.location = (16.0, 12.5, 16.0)
target = mathutils.Vector((0.0, 10.2, 0.0))
cam.rotation_euler = (cam.location - target).to_track_quat('Z', 'Y').to_euler()  # camera looks at target from outs
cam_data.clip_start = 0.5
cam_data.clip_end = 1000
sc.camera = cam
try:
    sc.view_settings.view_transform = 'Standard'
except Exception:
    pass

sun_d = bpy.data.lights.new("Sun", 'SUN'); sun_d.energy = 3.5
sun = bpy.data.objects.new("Sun", sun_d); link(sun)
sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
area_d = bpy.data.lights.new("Fill", 'AREA'); area_d.energy = 3000; area_d.size = 10
area = bpy.data.objects.new("Fill", area_d); link(area)
area.location = (-8, 14, -8)
area.rotation_euler = (math.radians(65), 0, math.radians(40))
pl_d = bpy.data.lights.new("Beacon", 'POINT'); pl_d.energy = 120; pl_d.color = (1, 0.6, 0.25)
pl = bpy.data.objects.new("Beacon", pl_d); link(pl); pl.location = (0, 11.7, 0)
add_cyl("BeaconLamp", 0.05, 0.08, (0, 11.7, 0), m_lamp)

sc.render.resolution_x = 1280; sc.render.resolution_y = 720; sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
sc.render.filepath = os.path.join(outdir, "test_render.png")
blend_path = os.path.join(outdir, "test_scene.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)

res = {"blender": bpy.app.version_string, "platform": sys.platform}
try:
    res["engine_list"] = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
except Exception:
    res["engine_list"] = []

def try_render(engine, samples, device='CPU'):
    sc.render.engine = engine
    if engine == 'CYCLES':
        sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.device = device; sc.cycles.use_adaptive_sampling = True
    else:
        try: sc.eevee.taa_render_samples = samples
        except Exception: pass
    t = time.time()
    path = os.path.join(outdir, "test_render_%s.png" % engine.lower())
    sc.render.filepath = path
    try:
        bpy.ops.render.render(write_still=True)
        return {"ok": True, "seconds": round(time.time() - t, 2), "file": path, "bytes": os.path.getsize(path) if os.path.exists(path) else 0}
    except Exception as e:
        return {"ok": False, "error": str(e)[:300]}

try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    found = []
    for dev_type in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
        try:
            prefs.compute_device_type = dev_type; prefs.get_devices()
            devs = [d.name for d in prefs.devices if d.type == dev_type]
            if devs: found.append((dev_type, devs))
        except Exception: pass
    res["cycles_gpu_devices"] = found
except Exception as e:
    res["cycles_gpu_devices_error"] = str(e)[:200]

res["cycles_cpu"] = try_render('CYCLES', 16)
res["eevee"] = try_render('BLENDER_EEVEE_NEXT', 16)
res["scene_meshes"] = len([o for o in bpy.data.objects if o.type == 'MESH'])
res["scene_tris"] = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
res["blend_bytes"] = os.path.getsize(blend_path)
res["total_seconds"] = round(time.time() - t0, 2)
with open(os.path.join(outdir, "blender_probe.json"), "w", encoding="utf-8") as f:
    json.dump(res, f, ensure_ascii=False, indent=2)
print("PROBE_DONE", json.dumps(res, ensure_ascii=False)[:600])
