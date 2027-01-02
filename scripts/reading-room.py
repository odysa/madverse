"""Blender 4.3, background mode. Export a fluted shaft and turned lamp shade."""
import bpy,bmesh,math,json,pathlib
bpy.ops.wm.read_factory_settings(use_empty=True)
def lathe(name,profile,n,flute):
    bm=bmesh.new()
    last=None
    for z,r in profile:
        row=[]
        for i in range(n):
            a=i*2*math.pi/n
            k=r-(flute if i%3==1 and 1<z<8 else 0)
            row.append(bm.verts.new((k*math.cos(a),k*math.sin(a),z)))
        if last:
            for j in range(n):bm.faces.new((last[j-1],last[j],row[j],row[j-1]))
        last=row
    mesh=bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    bpy.context.collection.objects.link(bpy.data.objects.new(name,mesh))
    return [[round(1000*t) for v in mesh.vertices for t in (v.co.x,v.co.z,-v.co.y)],
            [i for p in mesh.polygons for i in p.vertices]]
shaft=lathe('Ionic shaft',[(.48,.58),(.61,.58),(.67,.51),(.74,.55),(.81,.49),(1.02,.462),(7.98,.397),(8.1,.47),(8.21,.43),(8.38,.57),(8.48,.59)],48,.04)
shade=lathe('Reading light',[(1.11,.17),(1.135,.171),(1.24,.115),(1.26,.06),(1.26,.002)],12,0)
pathlib.Path('src/reading-stone.json').write_text(json.dumps([shaft,shade],separators=(',',':'))+'\n')
