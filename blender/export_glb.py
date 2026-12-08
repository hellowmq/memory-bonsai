import os
import bpy

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "memory-bonsai.glb")


def main():
    os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
    )
    print(f"Re-exported GLB: {GLB_PATH} ({os.path.getsize(GLB_PATH) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
