allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

// Override Java version for all subprojects (e.g. maplibre_gl requires Java 21
// but the host machine only provides JDK 17). Patched directly in pub-cache.

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
