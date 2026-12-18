pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        // the LiveKit SDK pulls a few artifacts from JitPack
        maven { url = uri("https://jitpack.io") }
    }
}
rootProject.name = "er4-call"
include(":app")
