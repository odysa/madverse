// One small, standalone module shared by the texture worker and main
// thread fallback. SIMD is optional. Keep the scalar game kernels separate.
#![no_std]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const PAGE: usize = 65536;
static mut PIXELS: [u8; PAGE] = [0; PAGE];
static mut TILES: [u8; PAGE] = [0; PAGE];

#[no_mangle]
pub extern "C" fn atlas_page() -> *mut u8 {
    core::ptr::addr_of_mut!(PIXELS).cast()
}

#[cfg(target_feature = "simd128")]
#[inline]
fn multiply(c: v128, a: v128) -> v128 {
    // For 0 <= x <= 65025, round(x/255) == ((x+128)*257)>>16.
    let t = i16x8_add(i16x8_mul(c, a), i16x8_splat(128));
    u16x8_shr(i16x8_add(t, u16x8_shr(t, 8)), 8)
}

#[cfg(target_feature = "simd128")]
#[inline]
fn premultiply(rgba: v128) -> v128 {
    let alpha = i8x16_shuffle::<3, 3, 3, 3, 7, 7, 7, 7, 11, 11, 11, 11, 15, 15, 15, 15>(rgba, rgba);
    let factors = v128_or(alpha, i32x4_splat(0xff000000u32 as i32));
    let low = multiply(
        u16x8_extend_low_u8x16(rgba),
        u16x8_extend_low_u8x16(factors),
    );
    let high = multiply(
        u16x8_extend_high_u8x16(rgba),
        u16x8_extend_high_u8x16(factors),
    );
    u8x16_narrow_i16x8(low, high)
}

// Both callers supply complete 16-byte blocks within the two pages.
// Source and destination are either identical or disjoint.
#[inline]
unsafe fn alpha(from: *const u8, to: *mut u8, bytes: usize) {
    #[cfg(target_feature = "simd128")]
    for i in (0..bytes).step_by(16) {
        let value = v128_load(from.add(i).cast());
        v128_store(to.add(i).cast(), premultiply(value));
    }
    #[cfg(not(target_feature = "simd128"))]
    for i in (0..bytes).step_by(4) {
        let a = *from.add(i + 3);
        for channel in i..i + 3 {
            let product = *from.add(channel) as u16 * a as u16;
            *to.add(channel) = ((product + 127) / 255) as u8;
        }
        *to.add(i + 3) = a;
    }
}

#[no_mangle]
pub extern "C" fn atlas_alpha(bytes: usize) {
    assert!(bytes <= PAGE && bytes % 16 == 0);
    let p = atlas_page();
    unsafe { alpha(p, p, bytes) }
}

// The input holds consecutive whole scanlines, e.g. eight rows of a
// 2048-wide sheet. Output is 2 or 4 contiguous slices, one per array
// layer. Fold alpha into the transpose so there is no second pixel pass.
#[no_mangle]
pub extern "C" fn atlas_tiles(line: usize, cols: usize, alpha: u32) -> *const u8 {
    assert!(matches!(line, 1024 | 2048 | 4096) && matches!(cols, 2 | 4));
    let src = atlas_page();
    let dest = core::ptr::addr_of_mut!(TILES).cast::<u8>();
    let rows = PAGE / (line * cols);
    for col in 0..cols {
        for row in 0..rows {
            // SAFETY: Both arrays have exactly PAGE bytes. The input and
            // output permutations each visit cols * rows disjoint spans
            // of line bytes. All valid line sizes divide PAGE / cols.
            unsafe {
                let from = src.add((row * cols + col) * line);
                let to = dest.add((col * rows + row) * line);
                if alpha & (1 << col) != 0 {
                    self::alpha(from, to, line)
                } else {
                    core::ptr::copy_nonoverlapping(from, to, line)
                }
            }
        }
    }
    dest
}
