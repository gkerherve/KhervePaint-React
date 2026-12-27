// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.

//! Printing. On the Mac the drawing's PDF goes to the system's print panel
//! through PDFKit, at its real size (smaller only when the paper is too
//! small). Elsewhere the page prints itself (src/app/print.ts).

#[tauri::command]
pub fn print_pdf(window: tauri::WebviewWindow, request: tauri::ipc::Request<'_>) -> Result<bool, String> {
    let tauri::ipc::InvokeBody::Raw(pdf) = request.body() else {
        return Err("no document".into());
    };
    let name = request.headers().get("name").and_then(|v| v.to_str().ok()).map(crate::fsops::percent_decode).unwrap_or_default();
    #[cfg(target_os = "macos")]
    {
        let pdf = pdf.clone();
        let ns = window.ns_window().map_err(|e| e.to_string())? as usize;
        window
            .run_on_main_thread(move || unsafe {
                mac::print(ns as *mut objc2::runtime::AnyObject, &pdf, &name);
            })
            .map_err(|e| e.to_string())?;
        Ok(true)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (window, pdf, name);
        Ok(false)
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use objc2::msg_send;
    use objc2::rc::{Allocated, Retained};
    use objc2::runtime::{AnyClass, AnyObject, Bool};
    use std::ffi::{c_void, CString};

    #[link(name = "PDFKit", kind = "framework")]
    unsafe extern "C" {}

    /// The document, held by PDFKit; none when it is not a PDF.
    pub unsafe fn document(pdf: &[u8]) -> Option<Retained<AnyObject>> {
        let data: Retained<AnyObject> = msg_send![AnyClass::get(c"NSData")?, dataWithBytes: pdf.as_ptr().cast::<c_void>(), length: pdf.len()];
        let doc: Allocated<AnyObject> = msg_send![AnyClass::get(c"PDFDocument")?, alloc];
        msg_send![doc, initWithData: &*data]
    }

    pub unsafe fn print(window: *mut AnyObject, pdf: &[u8], name: &str) -> Option<()> {
        let doc = document(pdf)?;
        let shared: Retained<AnyObject> = msg_send![AnyClass::get(c"NSPrintInfo")?, sharedPrintInfo];
        let info: Retained<AnyObject> = msg_send![&*shared, copy];
        let _: () = msg_send![&*info, setHorizontallyCentered: Bool::YES];
        let _: () = msg_send![&*info, setVerticallyCentered: Bool::YES];
        // kPDFPrintPageScaleDownToFit = 2
        let op: Option<Retained<AnyObject>> = msg_send![&*doc, printOperationForPrintInfo: &*info, scalingMode: 2isize, autoRotate: Bool::YES];
        let op = op?;
        let title = CString::new(name).ok()?;
        let title: Retained<AnyObject> = msg_send![AnyClass::get(c"NSString")?, stringWithUTF8String: title.as_ptr()];
        let _: () = msg_send![&*op, setJobTitle: &*title];
        let none = std::ptr::null_mut::<AnyObject>();
        let _: () = msg_send![&*op, runOperationModalForWindow: window, delegate: none, didRunSelector: None::<objc2::runtime::Sel>, contextInfo: std::ptr::null_mut::<c_void>()];
        Some(())
    }

    #[cfg(test)]
    mod tests {
        #[test]
        fn pdfkit_reads_a_page() {
            let pdf = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 72 72]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
            let doc = unsafe { super::document(pdf) }.expect("a document");
            let n: usize = unsafe { objc2::msg_send![&*doc, pageCount] };
            assert_eq!(n, 1);
            assert!(unsafe { super::document(b"no") }.is_none());
        }
    }
}
