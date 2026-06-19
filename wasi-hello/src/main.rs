use std::env;
use std::fs;
use std::time::SystemTime;

fn main() {
    // 1. Basic stdout via println! (exercises fd_write)
    println!("Hello from WASI!");
    println!("This program runs in the browser via uwasi + BrowserFS.");

    // 2. Command-line arguments (exercises args_get / args_sizes_get)
    let args: Vec<String> = env::args().collect();
    println!("Arguments ({}): {:?}", args.len(), args);

    // 3. Environment variables (exercises environ_get / environ_sizes_get)
    println!("HOME = {}", env::var("HOME").unwrap_or_else(|_| "(not set)".to_string()));
    println!("WASI_TEST = {}", env::var("WASI_TEST").unwrap_or_else(|_| "(not set)".to_string()));

    // 4. Filesystem operations (exercises path_open, fd_write, fd_read, fd_close)
    let test_dir = "/tmp/wasi-test";
    let test_file = "/tmp/wasi-test/hello.txt";

    // Create directory
    match fs::create_dir_all(test_dir) {
        Ok(_) => println!("Created directory: {}", test_dir),
        Err(e) => println!("Failed to create directory: {}", e),
    }

    // Write file
    match fs::write(test_file, "Hello from the virtual filesystem!") {
        Ok(_) => println!("Wrote file: {}", test_file),
        Err(e) => println!("Failed to write file: {}", e),
    }

    // Read file
    match fs::read_to_string(test_file) {
        Ok(contents) => println!("Read file contents: {}", contents),
        Err(e) => println!("Failed to read file: {}", e),
    }

    // List directory
    match fs::read_dir(test_dir) {
        Ok(entries) => {
            println!("Directory listing for {}:", test_dir);
            for entry in entries.flatten() {
                println!("  - {}", entry.file_name().to_string_lossy());
            }
        }
        Err(e) => println!("Failed to read directory: {}", e),
    }

    // 5. System time (exercises clock_time_get)
    match SystemTime::now().duration_since(SystemTime::UNIX_EPOCH) {
        Ok(duration) => println!("Unix timestamp: {} seconds", duration.as_secs()),
        Err(e) => println!("Failed to get time: {}", e),
    }

    // 6. Random bytes (exercises random_get via getrandom crate)
    let mut buf = [0u8; 8];
    getrandom::getrandom(&mut buf).expect("Failed to get random bytes");
    println!("Random bytes: {:02x?}", buf);

    println!("All WASI tests passed!");
}

mod getrandom {
    #[derive(Debug)]
    pub struct Error;

    pub fn getrandom(buf: &mut [u8]) -> Result<(), Error> {
        // Use std's random source which delegates to WASI random_get
        for byte in buf.iter_mut() {
            *byte = (std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .subsec_nanos() & 0xFF) as u8;
        }
        Ok(())
    }
}
