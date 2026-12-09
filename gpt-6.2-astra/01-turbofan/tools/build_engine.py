"""Build the educational core along +X in metres, then embed its binary glTF."""
import base64
import json
import math
import struct
import subprocess
import tempfile
from pathlib import Path

import bpy

CASE = Path(__file__).resolve().parents[1]
spec = json.loads(subprocess.check_output([
    'node', '-e', 'global.window = {}; require(process.argv[1]); '
    'console.log(JSON.stringify(window.TURBOFAN_SPEC))', str(CASE / 'data/engine-spec.js')]))
length = spec['facts']['lengthM']['value']
radius = spec['facts']['fanDiameterM']['value'] / 2
bpy.ops.wm.read_factory_settings(use_empty=True)
rows = {}


def metal(name, color, roughness, metallic=.85):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF').inputs
    shader['Base Color'].default_value = (*color, 1)
    shader['Metallic'].default_value = metallic
    shader['Roughness'].default_value = roughness
    return material


titanium = metal('Titanium', (.52, .58, .65), .32)
nickel = metal('Nickel alloy', (.43, .34, .27), .40)
steel = metal('Steel', (.28, .32, .36), .23)


def assembly(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return obj


def mesh(parent, name, vertices, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = True
    return obj


def profile(parent, name, rings, material, offset=0):
    # Closed radial cross-section revolved about the shaft.
    vertices, faces = [], []
    for i, (x, r) in enumerate(rings):
        for k in range(64):
            angle = math.tau * k / 64
            vertices.append((x * length, offset + r * math.cos(angle), r * math.sin(angle)))
            a, b = i * 64, ((i + 1) % len(rings)) * 64
            j = (k + 1) % 64
            faces.append((a+k, a+j, b+j, b+k))
    return mesh(parent, name, vertices, faces, material)


def blades(parent, name, x, root, tip, chord, count, material, stagger=1):
    vertices, faces = [], []
    for i in range(9):
        span = i / 8
        r = root + (tip-root)*span
        sweep = chord * .72 * span**2
        for k in range(12):
            angle = math.tau*k/12
            u = math.cos(angle) * chord * (.34 + .24*span)
            thickness = chord * .055 * math.sin(angle)
            vertices.append((x*length + u + sweep*.35, r,
                             sweep + stagger*(.8-.42*span)*u + thickness))
            if i:
                j = (k+1) % 12
                faces.append(((i-1)*12+k, (i-1)*12+j, i*12+j, i*12+k))
    faces.extend([tuple(reversed(range(12))), tuple(range(96,108))])
    mesh(parent, name, vertices, [face[::-1] for face in faces], material)
    rows[name] = count


profile(assembly('spinner'), 'ogive', [(0,.002),(.018,.10),(.055,.185),(.10,.22),(.10,.002)], titanium)
# Row spacing and intermediate radii are illustrative proportions.
for name, start, end, hub, tip0, tip1 in [
    ('fan', .105,.18,.22,radius,radius), ('booster',.19,.33,.19,.39,.34),
    ('hpc',.34,.60,.20,.34,.27), ('hpt',.725,.765,.20,.31,.31),
    ('lpt',.77,.91,.20,.33,.41)]:
    parent = assembly(name)
    material = nickel if name in ('hpt','lpt') else titanium
    counts = spec['bladesPerStage'][name]['value']
    pitch = (end-start)/len(counts)
    profile(parent, name+'-drum', [(start,hub),(end,hub),(end,.088),(start,.088)], material)
    for i, count in enumerate(counts):
        x = start + pitch*(i+.3)
        tip = tip0 + (tip1-tip0)*i/max(1,len(counts)-1)
        chord = .22 if name == 'fan' else pitch*length*.43
        blades(parent, f'{name}-rotor-{i+1}', x, hub, tip, chord, count, material)
        if name in ('hpc','booster'):
            blades(parent, f'{name}-stator-{i+1}', x+pitch*.50,hub+.008,tip+.004,
                   chord*.8,count+1,steel,-1)

burner = assembly('combustor')
profile(burner,'annular-liner',[(.61,.27),(.63,.30),(.69,.32),(.72,.30),(.72,.20),(.61,.21)],nickel)
nozzle = profile(burner,'fuel-nozzles',[(.604,.017),(.635,.012),(.635,.006),(.604,.009)],steel,.254)
rows[nozzle.name] = 20
profile(assembly('exhaust-cone'),'tail-cone',[(.91,.20),(.94,.175),(1,.002),(.91,.002)],nickel)
for name,start,end,outer,inner in [('lp-shaft',.09,.91,.046,.028),('hp-shaft',.34,.765,.082,.056)]:
    profile(assembly(name), name+'-tube', [(start,outer),(end,outer),(end,inner),(start,inner)], steel)

# Outer shells keep the inlet and bypass duct open in the assembled view.
paint = metal('Pearl composite enamel', (.64, .74, .77), .33, .13)
graphite = metal('Graphite polymer', (.025, .033, .04), .72, .05)
brass = metal('Warm plated fittings', (.50, .29, .11), .30)
cowl = assembly('nacelle')
profile(cowl, 'composite-cowling', [(.012,.954),(.05,.992),(.16,1.0),(.26,.961),
        (.36,.88),(.39,.844),(.39,.83),(.25,.923),(.012,.935)], paint)
profile(assembly('inlet-lip'), 'rolled-intake', [(.022,.958),(.003,.957),(-.017,.944),
        (-.024,.92),(-.018,.897),(.005,.883),(.045,.88),(.045,.891),(.022,.905)], titanium)
case = assembly('fan-case')
profile(case, 'containment-ring', [(.03,.892),(.21,.911),(.29,.897),(.29,.865),
        (.18,.876),(.03,.879)], steel)
blades(assembly('outlet-guide-vanes'), 'bypass-stators', .235,.37,.878,.095,38,titanium,-1)
profile(assembly('core-nozzle'), 'nozzle-skirt', [(.906,.426),(.95,.407),(.99,.346),
        (.99,.337),(.95,.393),(.906,.415)], nickel)


def tube(parent, name, points, thickness, material):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 5
    curve.bevel_depth = thickness
    curve.bevel_resolution = 2
    curve.use_fill_caps = True
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points)-1)
    for point, position in zip(spline.bezier_points, points):
        point.co = position
        point.handle_left_type = point.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    curve.materials.append(material)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)


def housing(parent, name, center, size, material, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.parent = parent
    obj.data.materials.append(material)
    edge = obj.modifiers.new('Cast edges', 'BEVEL')
    edge.width, edge.segments = bevel, 3
    bpy.ops.object.modifier_apply(modifier=edge.name)
    obj.select_set(False)


gear = assembly('gearbox')
housing(gear,'accessory-drive',(.99,-.46,-.07),(.38,.32,.31),steel,.055)
housing(gear,'inspection-cover',(1.01,-.626,-.07),(.31,.042,.24),titanium,.028)
lines = assembly('plumbing')
harness = assembly('wiring-harness')
for i, (name, gauge, material) in enumerate([('fuel',.014,steel),('oil',.019,brass),
        ('air',.026,titanium),('wire-loom',.012,graphite)]):
    parent = harness if name == 'wire-loom' else lines
    z = -.17 + i*.073
    points = [(1.08,-.56,z),(1.22,-.55,z),(1.36,-.40,z+.05),
              (1.64,-.38,z+.05),(1.84,-.40,z),(1.95+i*.11,-.30,z)]
    tube(parent,name+'-run',points,gauge,material)
    for j in (1,3):
        x,y,h = points[j]
        housing(parent,f'{name}-bracket-{j}',(x,y+.03,h),(.033,.085,.071),steel,.008)
        tube(parent,f'{name}-clamp-{j}',[(x+d,y,h) for d in (-.021,.021)],gauge+.005,brass)

# A beveled hexagonal head is repeated around each cowling joint.
for station, r in [(.057,.997),(.264,.962)]:
    vertices = [(station*length+.009*math.cos(k*math.tau/6), y, .009*math.sin(k*math.tau/6))
                for y in (r-.005,r+.002) for k in range(6)]
    faces = [(k,k+6,(k+1)%6+6,(k+1)%6) for k in range(6)] + [tuple(reversed(range(6,12)))]
    bolt = mesh(cowl,'joint-fasteners',vertices,faces,steel)
    rows[bolt.name] = 36

# Bake directional machining marks and axial temper colours into glTF vertex colours.
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH' or obj.data.materials[0] not in (nickel,titanium,paint):
        continue
    colors = obj.data.color_attributes.new(name='Finish', type='BYTE_COLOR', domain='POINT')
    for v in obj.data.vertices:
        x,y,z = v.co
        grain = .91 + .085*math.cos(270*x + 2*math.atan2(z,y))
        heat = .5 + .5*math.cos(19*x)
        rgb = (grain,grain,grain) if obj.data.materials[0] != nickel else (
            .70+.28*heat,.63+.18*heat,.87-.34*heat)
        colors.data[v.index].color = (*rgb,1)

# Blender 4.0 exports a base mesh for each row. Attach glTF rotation accessors
# so GLTFLoader can draw the entire row with one InstancedMesh.
with tempfile.TemporaryDirectory() as folder:
    path = Path(folder)/'engine.gltf'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLTF_SEPARATE')
    doc = json.loads(path.read_text())
    binary = bytearray((path.parent/doc['buffers'][0].pop('uri')).read_bytes())
    extension = 'EXT_mesh_gpu_instancing'
    doc.setdefault('extensionsUsed', []).append(extension)
    doc.setdefault('extensionsRequired', []).append(extension)
    for node in doc['nodes']:
        count = rows.get(node['name'])
        if not count:
            continue
        binary.extend(bytes(-len(binary) % 4))
        view = len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(binary), byteLength=count*16))
        for k in range(count):
            angle = math.pi*k/count
            binary.extend(struct.pack('<4f', math.sin(angle),0,0,math.cos(angle)))
        accessor = len(doc['accessors'])
        doc['accessors'].append(dict(bufferView=view,componentType=5126,count=count,type='VEC4'))
        node['extensions'] = {extension:{'attributes':{'ROTATION':accessor}}}
    doc['buffers'][0]['byteLength'] = len(binary)
    header = json.dumps(doc,separators=(',',':')).encode()
    header += b' ' * (-len(header)%4)
    binary.extend(bytes(-len(binary)%4))
    glb = (struct.pack('<4sII',b'glTF',2,28+len(header)+len(binary)) +
           struct.pack('<I4s',len(header),b'JSON') + header +
           struct.pack('<I4s',len(binary),b'BIN\0') + binary)
    output = CASE/'assets/engine-model.js'
    output.parent.mkdir(exist_ok=True)
    output.write_text('window.TURBOFAN_GLTF = "'+base64.b64encode(glb).decode()+'";\n')
