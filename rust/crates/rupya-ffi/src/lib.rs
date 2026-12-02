use rupya_core::{dispatch::dispatch_json, pdf::extract_text_from_buffer};
use std::ffi::{c_char, CStr, CString};

#[repr(C)]
pub struct RupyaBuffer {
    pub ptr: *mut c_char,
    pub len: usize,
    pub is_error: bool,
}

fn cstring_result(res: Result<String, String>) -> RupyaBuffer {
    let (msg, is_error) = match res {
        Ok(ok) => (ok, false),
        Err(err) => (err, true),
    };
    let len = msg.len();
    match CString::new(msg) {
        Ok(cstr) => RupyaBuffer {
            ptr: cstr.into_raw(),
            len,
            is_error,
        },
        Err(_) => RupyaBuffer {
            ptr: std::ptr::null_mut(),
            len: 0,
            is_error: true,
        },
    }
}

/// # Safety
/// `op` and `payload_json` must be valid NUL-terminated C strings.
#[no_mangle]
pub unsafe extern "C" fn rupya_ffi_call_json(
    op: *const c_char,
    payload_json: *const c_char,
) -> RupyaBuffer {
    if op.is_null() || payload_json.is_null() {
        return cstring_result(Err("Null FFI pointer passed".to_string()));
    }

    // SAFETY: Caller ensures `op` and `payload_json` are valid NUL-terminated C strings.
    let (op_res, payload_res) = unsafe {
        (
            CStr::from_ptr(op).to_str(),
            CStr::from_ptr(payload_json).to_str(),
        )
    };

    match (op_res, payload_res) {
        (Ok(op_str), Ok(payload_str)) => cstring_result(dispatch_json(op_str, payload_str)),
        _ => cstring_result(Err("Invalid UTF-8 FFI input".to_string())),
    }
}

/// # Safety
/// `ptr` must point to `len` readable bytes for the duration of this call.
#[no_mangle]
pub unsafe extern "C" fn rupya_ffi_extract_pdf(ptr: *const u8, len: usize) -> RupyaBuffer {
    if ptr.is_null() || len == 0 {
        return cstring_result(Ok(String::new()));
    }
    // SAFETY: Caller guarantees `ptr` points to `len` readable bytes during call.
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    cstring_result(Ok(extract_text_from_buffer(bytes)))
}

/// # Safety
/// `buf.ptr` must have been returned by this library and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn rupya_ffi_free_buffer(buf: RupyaBuffer) {
    if buf.ptr.is_null() {
        return;
    }
    // SAFETY: `buf.ptr` was allocated via `CString::into_raw` by this library.
    unsafe {
        drop(CString::from_raw(buf.ptr));
    }
}
