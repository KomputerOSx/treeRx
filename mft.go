package main

import (
	"fmt"
	"math"
	"unsafe"

	"golang.org/x/sys/windows"
)

type NTFSVolumeDataBuffer struct {
	VolumeSerialNumber           int64
	NumberSectors                int64
	TotalClusters                int64
	FreeClusters                 int64
	TotalReserved                int64
	BytesPerSector               uint32
	BytesPerCluster              uint32
	BytesPerFileRecordSegment    uint32
	ClustersPerFileRecordSegment uint32
	MftValidDataLength           int64
	MftStartLcn                  int64
	Mft2StartLcn                 int64
	MftZoneStart                 int64
	MftZoneEnd                   int64
}

type MFTEnumDataV0 struct {
	StartFileReferenceNumber uint64
	LowUsn                   int64
	HighUsn                  int64
}

type USNRecordV2 struct {
	RecordLength              uint32
	MajorVersion              uint16
	MinorVersion              uint16
	FileReferenceNumber       uint64
	ParentFileReferenceNumber uint64
	Usn                       int64
	TimeStamp                 int64
	Reason                    uint32
	SourceInfo                uint32
	SecurityId                uint32
	FileAttributes            uint32
	FileNameLength            uint16
	FileNameOffset            uint16
	FileName                  [1]uint16
}

type MFTEntry struct {
	RefNum    uint64
	ParentRef uint64
	Name      string
	Size      int64
	IsDir     bool
}

func CTL_CODE(deviceType, function, method, access uint32) uint32 {
	return (deviceType << 16) | (access << 14) | (function << 2) | method
}

const (
	FILE_DEVICE_DISK      = 0x00000007
	METHOD_BUFFERED       = 0
	FILE_ANY_ACCESS       = 0
	FILE_READ_ACCESS      = 0x0001
)

func openVolume(driveLetter string) (windows.Handle, error) {
	volumePath := fmt.Sprintf(`\\.\%s:`, driveLetter)

	handle, err := windows.CreateFile(
		windows.StringToUTF16Ptr(volumePath),
		windows.GENERIC_READ,
		windows.FILE_SHARE_READ|windows.FILE_SHARE_WRITE,
		nil,
		windows.OPEN_EXISTING,
		0,
		0,
	)

	if err != nil {
		return windows.InvalidHandle, fmt.Errorf("error accesing windowsa api on window.CreateFile: %v", err)
	}

	return handle, err
}

func getVolumeData(handle windows.Handle, ctlCode uint32) (NTFSVolumeDataBuffer, error) {
	var volumeData NTFSVolumeDataBuffer
	var bytesReturned uint32

	err := windows.DeviceIoControl(
		handle,
		ctlCode,
		nil, 0, // No input buffer needed
		(*byte)(unsafe.Pointer(&volumeData)),
		uint32(unsafe.Sizeof(volumeData)),
		&bytesReturned,
		nil,
	)

	if err != nil {
		return NTFSVolumeDataBuffer{}, err
	}

	return volumeData, nil
}

func enumarateMFT(handle windows.Handle, dataBuffer NTFSVolumeDataBuffer, ctlCode uint32) (map[uint64]MFTEntry, error) {
	mftEntry := make(map[uint64]MFTEntry)
	mftEnum := MFTEnumDataV0{StartFileReferenceNumber: 0, LowUsn: 0, HighUsn: math.MaxInt64}
	buf := 
	for {
		n, readErr := getVolumeData(handle, ctlCode)

		if readErr == windows.ERROR_HANDLE_EOF {
			break
		}
		if readErr != nil {
			 return nil, fmt.Errorf("read failed: %s", readErr)
		}

		mftEntry[buf]

	}
	return mftEntry, nil
}
