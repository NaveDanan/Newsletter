package filesystem

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	"image/color"
	"image/jpeg"
	"math"
	"testing"
)

func TestNewsletterThumbnailResize(t *testing.T) {
	src := image.NewNRGBA(image.Rect(4, 8, 8, 20))
	bands := []color.NRGBA{
		{R: 255, A: 255},
		{G: 255, A: 255},
		{B: 255, A: 255},
	}
	for y := 8; y < 20; y++ {
		for x := 4; x < 8; x++ {
			src.SetNRGBA(x, y, bands[(y-8)/4])
		}
	}

	cases := []struct {
		name, mode    string
		width, height int
		wantW, wantH  int
		wantColor     color.NRGBA
	}{
		{"top crop", "t", 4, 4, 4, 4, bands[0]},
		{"center crop", "", 4, 4, 4, 4, bands[1]},
		{"bottom crop", "b", 4, 4, 4, 4, bands[2]},
		{"fit", "f", 4, 6, 2, 6, color.NRGBA{}},
		{"fit rounds down", "f", 4, 11, 3, 11, color.NRGBA{}},
		{"fit without upscaling", "f", 8, 24, 4, 12, color.NRGBA{}},
		{"auto width", "", 0, 6, 2, 6, color.NRGBA{}},
		{"auto height", "", 2, 0, 2, 6, color.NRGBA{}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			thumb, err := resizeThumbnail(src, tc.width, tc.height, tc.mode)
			if err != nil {
				t.Fatal(err)
			}
			if want := image.Rect(0, 0, tc.wantW, tc.wantH); thumb.Bounds() != want {
				t.Fatalf("bounds = %v, want %v", thumb.Bounds(), want)
			}
			if got := thumb.NRGBAAt(0, 0); tc.wantColor.A != 0 && got != tc.wantColor {
				t.Fatalf("top left = %v, want %v", got, tc.wantColor)
			}
		})
	}
}

func TestNewsletterThumbnailOutputLimit(t *testing.T) {
	src := image.NewNRGBA(image.Rect(0, 0, 4, 12))
	for _, size := range []image.Point{
		{X: maxThumbnailDimension + 1, Y: 1},
		{X: maxThumbnailDimension, Y: maxThumbnailDimension},
		{X: maxThumbnailDimension / 2}, // inferred height exceeds the dimension limit
	} {
		if _, err := resizeThumbnail(src, size.X, size.Y, ""); !errors.Is(err, errThumbnailSize) {
			t.Errorf("resize %v returned %v, want %v", size, err, errThumbnailSize)
		}
	}
}

func TestNewsletterThumbnailSmallCropKeepsAspectRatio(t *testing.T) {
	src := image.NewNRGBA(image.Rect(0, 0, 4, 3))
	for y, value := range []uint8{0, 120, 240} {
		for x := 0; x < 4; x++ {
			src.SetNRGBA(x, y, color.NRGBA{R: value, A: 255})
		}
	}
	full, err := resizeThumbnail(src, 160, 0, "")
	if err != nil {
		t.Fatal(err)
	}
	if full.Bounds().Dy() != 120 {
		t.Fatalf("full-height resize is %d pixels high, want 120", full.Bounds().Dy())
	}
	crop, err := resizeThumbnail(src, 160, 90, "t")
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range []int{20, 45, 80} {
		if got, want := crop.NRGBAAt(0, row).R, full.NRGBAAt(0, row).R; math.Abs(float64(got)-float64(want)) > 1 {
			t.Errorf("row %d red channel is %d, want %d", row, got, want)
		}
	}
}

func TestNewsletterThumbnailJPEGOrientation(t *testing.T) {
	src := image.NewGray(image.Rect(0, 0, 32, 16))
	for y := 0; y < 16; y++ {
		for x := 0; x < 32; x++ {
			src.SetGray(x, y, color.Gray{Y: uint8(40 + (x/16)*60 + (y/8)*120)})
		}
	}
	var encoded bytes.Buffer
	if err := jpeg.Encode(&encoded, src, &jpeg.Options{Quality: 100}); err != nil {
		t.Fatal(err)
	}
	baseJPEG := encoded.Bytes()
	reference, err := jpeg.Decode(bytes.NewReader(baseJPEG))
	if err != nil {
		t.Fatal(err)
	}

	corners := [...]image.Point{{4, 4}, {27, 4}, {4, 11}, {27, 11}}
	for orientation, corner := range []int{0, 1, 3, 2, 0, 2, 3, 1} {
		flag := uint16(orientation + 1)
		var order binary.AppendByteOrder = binary.LittleEndian
		byteOrderMark := "II"
		if flag%2 == 0 {
			order, byteOrderMark = binary.BigEndian, "MM"
		}
		var payload bytes.Buffer
		payload.WriteString("Exif\x00\x00" + byteOrderMark)
		payload.Write(order.AppendUint16(nil, 42))
		payload.Write(order.AppendUint32(nil, 8))
		payload.Write(order.AppendUint16(nil, 1))
		payload.Write(order.AppendUint16(nil, 0x0112))
		payload.Write(order.AppendUint16(nil, 3))
		payload.Write(order.AppendUint32(nil, 1))
		payload.Write(order.AppendUint16(nil, flag))
		payload.Write(order.AppendUint16(nil, 0))
		payload.Write(order.AppendUint32(nil, 0))

		var jpg bytes.Buffer
		jpg.Write(baseJPEG[:2])
		jpg.Write([]byte{0xff, 0xe1})
		jpg.Write(binary.BigEndian.AppendUint16(nil, uint16(payload.Len()+2)))
		jpg.Write(payload.Bytes())
		jpg.Write(baseJPEG[2:])

		img, err := decodeThumbnailSource(&jpg, "jpeg")
		if err != nil {
			t.Fatalf("orientation %d: %v", flag, err)
		}
		want := image.Rect(0, 0, 32, 16)
		if flag >= 5 {
			want = image.Rect(0, 0, 16, 32)
		}
		if img.Bounds() != want {
			t.Fatalf("orientation %d bounds = %v, want %v", flag, img.Bounds(), want)
		}
		point := corners[corner]
		got := color.GrayModel.Convert(img.At(4, 4))
		if want := color.GrayModel.Convert(reference.At(point.X, point.Y)); got != want {
			t.Fatalf("orientation %d top left = %v, want %v", flag, got, want)
		}
	}
}

func TestNewsletterThumbnailEncode(t *testing.T) {
	for mime, wantFormat := range map[string]string{
		"image/jpeg": "jpeg",
		"image/gif":  "gif",
		"image/tiff": "tiff",
		"image/bmp":  "bmp",
		"image/png":  "png",
		"image/webp": "png",
	} {
		t.Run(mime, func(t *testing.T) {
			src := image.NewNRGBA(image.Rect(0, 0, 3, 2))
			src.SetNRGBA(1, 0, color.NRGBA{R: 255, A: 255})
			contentType, encode := thumbnailEncoder(mime)
			var encoded bytes.Buffer
			if err := encode(&encoded, src); err != nil {
				t.Fatal(err)
			}
			config, format, err := image.DecodeConfig(&encoded)
			if err != nil || format != wantFormat || config.Width != 3 || config.Height != 2 {
				t.Fatalf("decoded %s %dx%d, err = %v", format, config.Width, config.Height, err)
			}
			wantType := mime
			if mime == "image/webp" {
				wantType = "image/png"
			}
			if contentType != wantType {
				t.Fatalf("Content-Type = %s, want %s", contentType, wantType)
			}
		})
	}
}
