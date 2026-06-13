package main

import (
	"context"
	"fmt"
	"os"
	"syscall"
	"unsafe"
)

// App struct
type App struct {
	ctx context.Context
}

type DriveInfo struct {
	Letter    string // e.g., "C:"
	Label     string // e.g., "OS_Install"
	TotalSize string // e.g., "500GB"
	FreeSpace string // e.g., "120GB"
}



// type ProgressCallback struct {
// 	totalFiles int
// 	totalRead int
// 	current int
// 	OnProgress func(current, totalFiles, totalRead)
// }

type SearchFile struct {
	name string
	path string
	size int
	pertageDrive int

}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

// Greet returns a greeting for the given name
func (a *App) Greet(name string) string {
	return fmt.Sprintf("Hello %s, It's show time!", name)
}

func (a *App) GetDrives() ([]string, error) {

	kernel32 := syscall.NewLazyDLL("kernel32.dll")
	getDriveStrings := kernel32.NewProc("GetLogicalDriveStringsW")

	r1, _, err := getDriveStrings.Call(0, 0)
	if r1 == 0 {
		return nil, fmt.Errorf("failed getting buffer size: %w", err)
	}

	bufferSize := uint32(r1)
	buffer := make([]uint16, bufferSize)

	r1, _, err = getDriveStrings.Call(
		uintptr(bufferSize),
		uintptr(unsafe.Pointer(&buffer[0])),
	)
	if r1 == 0 {
		return nil, fmt.Errorf("failed retrieving drive strings: %w", err)
	}

	var drives []string
	var currentDrive []uint16

	for _, v := range buffer {
		if v == 0 {
			// If we hit a null terminator and we have accumulated characters,
			// convert them to a standard Go string.
			if len(currentDrive) > 0 {
				drives = append(drives, syscall.UTF16ToString(currentDrive))
				currentDrive = []uint16{} // Reset for the next drive
			}
		} else {
			currentDrive = append(currentDrive, v)
		}
	}

	return drives, nil

}

func (a *App) ReadDrive(dir string) (map[string]SearchFile, error) {

	results, err := searchDir(dir)
	if err != nil {
		fmt.Errorf("error occurred during reading drive %s: %v", dir, err)
	}

	return results, nil

}

func searchDir(path string, ) (map[string]SearchFile, error) {
	base := path
	data := make(map[string]SearchFile)

	files, err := os.ReadDir(base)
	if err != nil {
		fmt.Errorf("error reading %s: %v", err)
	}

	for _, i := range files {
    filePath := base + "\\" + i.Name()

    if i.IsDir() {
        results, err := searchDir(filePath)
        if err != nil {
            fmt.Errorf("error trying to read %s: %v", base, err)
        }
        for k, j := range results {
            data[k] = j  // k is already the unique path from recursive call
        }
    }

    fileInfo, err := i.Info()
    if err != nil {
        fmt.Errorf("error trying to get info of %s: %v", base, err)
    }

    data[filePath] = SearchFile{name: i.Name(), path: filePath, size: int(fileInfo.Size())}
	}

	return data, nil
}