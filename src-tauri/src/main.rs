// Empêche l'ouverture d'une console sur Windows en mode release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    redteam_mindmap_lib::run()
}