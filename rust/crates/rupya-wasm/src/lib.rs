use rupya_core::{dispatch::dispatch_json, pdf::extract_text_from_buffer};
use std::cell::RefCell;

thread_local! {
    static LAST_RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn store_result(bytes: Vec<u8>) {
    LAST_RESULT.with(|cell| {
        if let Ok(mut buf) = cell.try_borrow_mut() {
            *buf = bytes;
        }
    });
}

/// Allocate `len` bytes inside WASM linear memory for host-to-guest writes.
#[no_mangle]
pub extern "C" fn rupya_alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    let boxed = vec![0u8; len].into_boxed_slice();
    Box::into_raw(boxed) as *mut u8
}

/// # Safety
/// `ptr` must have been returned by `rupya_alloc(len)` with identical `len`.
#[no_mangle]
pub unsafe extern "C" fn rupya_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    // SAFETY: Caller only passes `(ptr, len)` returned by `rupya_alloc(len)`,
    // which created a `Box<[u8]>` of exact length `len`.
    unsafe {
        let slice_ptr = std::ptr::slice_from_raw_parts_mut(ptr, len);
        drop(Box::from_raw(slice_ptr));
    }
}

#[no_mangle]
pub extern "C" fn rupya_result_ptr() -> *const u8 {
    LAST_RESULT.with(|cell| match cell.try_borrow() {
        Ok(buf) => buf.as_ptr(),
        Err(_) => std::ptr::null(),
    })
}

#[no_mangle]
pub extern "C" fn rupya_result_len() -> usize {
    LAST_RESULT.with(|cell| match cell.try_borrow() {
        Ok(buf) => buf.len(),
        Err(_) => 0,
    })
}

unsafe fn slice_from_ffi<'a>(ptr: *const u8, len: usize) -> &'a [u8] {
    if ptr.is_null() || len == 0 {
        return &[];
    }
    // SAFETY: Non-null linear-memory buffer valid for `len` bytes during synchronous call.
    unsafe { std::slice::from_raw_parts(ptr, len) }
}

/// # Safety
/// `(op_ptr, op_len)` and `(in_ptr, in_len)` must point to valid WASM linear memory slices.
#[no_mangle]
pub unsafe extern "C" fn rupya_call_json(
    op_ptr: *const u8,
    op_len: usize,
    in_ptr: *const u8,
    in_len: usize,
) -> i32 {
    // SAFETY: Caller passes UTF-8 slices allocated via `rupya_alloc`.
    let op_bytes = unsafe { slice_from_ffi(op_ptr, op_len) };
    // SAFETY: Caller passes UTF-8 JSON payload slice allocated via `rupya_alloc`.
    let in_bytes = unsafe { slice_from_ffi(in_ptr, in_len) };

    let Ok(op) = std::str::from_utf8(op_bytes) else {
        store_result(b"Invalid UTF-8 operation name".to_vec());
        return 1;
    };
    let Ok(payload) = std::str::from_utf8(in_bytes) else {
        store_result(b"Invalid UTF-8 JSON payload".to_vec());
        return 1;
    };

    match dispatch_json(op, payload) {
        Ok(json_out) => {
            store_result(json_out.into_bytes());
            0
        }
        Err(err_msg) => {
            store_result(err_msg.into_bytes());
            1
        }
    }
}

/// # Safety
/// `(in_ptr, in_len)` must point to valid WASM linear memory bytes.
#[no_mangle]
pub unsafe extern "C" fn rupya_extract_pdf_bytes(in_ptr: *const u8, in_len: usize) -> i32 {
    // SAFETY: Caller passes raw PDF bytes allocated via `rupya_alloc`.
    let pdf_bytes = unsafe { slice_from_ffi(in_ptr, in_len) };
    let text = extract_text_from_buffer(pdf_bytes);
    store_result(text.into_bytes());
    0
}
