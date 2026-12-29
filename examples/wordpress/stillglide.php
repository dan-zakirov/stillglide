<?php
/**
 * Plugin Name: Stillglide Gallery
 * Description: Choose the Stillglide style on a Gallery block and link its images to media files.
 * Version: 0.1.6
 * Requires at least: 6.5
 * License: MIT
 * Author: Dan Zakirov
 * Plugin URI: https://github.com/dan-zakirov/stillglide
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', static function () {
    register_block_style( 'core/gallery', [
        'name'  => 'stillglide',
        'label' => 'Stillglide',
    ] );
} );

add_action( 'wp_enqueue_scripts', static function () {
    $base = plugin_dir_url( __FILE__ );
    $version = get_file_data( __FILE__, [ 'version' => 'Version' ] )['version'];
    wp_enqueue_style( 'stillglide-gallery', $base . 'lightbox.css', [], $version );
    wp_enqueue_script_module( 'stillglide-gallery', $base . 'gallery.js', [], $version );
} );
