cmake_minimum_required(VERSION 3.22)
project(mp3lame C)
file(GLOB LAME_SOURCES ${CMAKE_CURRENT_SOURCE_DIR}/lame/*.c)
add_library(mp3lame SHARED ${LAME_SOURCES} lame_jni.c)
target_include_directories(mp3lame PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/lame)
target_compile_definitions(mp3lame PRIVATE STDC_HEADERS HAVE_STDINT_H ieee754_float32_t=float)
target_compile_options(mp3lame PRIVATE -O3 -fno-strict-aliasing -w)
if(ANDROID)
    target_link_libraries(mp3lame log m)
else()
    target_include_directories(mp3lame PRIVATE
        "$ENV{JAVA_HOME}/include"
        "$ENV{JAVA_HOME}/include/linux"
    )
    target_link_libraries(mp3lame m)
endif()
target_link_options(mp3lame PRIVATE -Wl,-z,max-page-size=16384)
