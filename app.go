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
	Name         string
	Path         string
	Size         int
	PertageDrive int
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

	newMap := make(map[string]SearchFile)
	results, err := searchDir(dir, newMap)
	if err != nil {
		return nil, fmt.Errorf("error reading drive %s: %v", dir, err)
	}

	return results, nil

}

func searchDir(path string, m map[string]SearchFile) (map[string]SearchFile, error) {
	files, err := os.ReadDir(path)
	if err != nil {
		return nil, fmt.Errorf("error reading %s: %v", path, err)
	}

	for _, i := range files {
		filePath := path + "\\" + i.Name()

		if i.IsDir() {
			if _, err := searchDir(filePath, m); err != nil {
				return nil, fmt.Errorf("error reading %s: %v", filePath, err)
			}
		}

		fileInfo, err := i.Info()
		if err != nil {
			return nil, fmt.Errorf("error getting info of %s: %v", filePath, err)
		}

		m[filePath] = SearchFile{Name: i.Name(), Path: filePath, Size: int(fileInfo.Size())}
	}

	return m, nil
}