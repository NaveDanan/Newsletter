package filesystem

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"io"
	"math"

	"golang.org/x/image/bmp"
	"golang.org/x/image/draw"
	"golang.org/x/image/tiff"
	_ "golang.org/x/image/webp"
)

const (
	maxJPEGMetadataBytes     = 1 << 20
	maxThumbnailDimension    = 8192
	maxThumbnailPixels       = 16 << 20
	maxThumbnailKernelPixels = 1 << 20
)

var errThumbnailSize = errors.New("thumbnail dimensions exceed the output limit")

func decodeThumbnailSource(r io.Reader, format string) (image.Image, error) {
	var orientation uint16
	if format == "jpeg" {
		// Replay the JPEG header without reopening the file in object storage.
		var prefix bytes.Buffer
		orientation = readJPEGOrientation(io.TeeReader(io.LimitReader(r, maxJPEGMetadataBytes), &prefix))
		r = io.MultiReader(&prefix, r)
	}

	img, _, err := image.Decode(r)
	if err != nil {
		return nil, err
	}
	if orientation >= 2 && orientation <= 8 {
		return orientedThumbnail{Image: img, orientation: orientation}, nil
	}
	return img, nil
}

// readJPEGOrientation only reads header segments. Each APP1 segment is bounded
// by its 16-bit length, and the EXIF offsets stay inside that segment.
func readJPEGOrientation(r io.Reader) uint16 {
	header := bufio.NewReader(r)
	var word [2]byte
	if _, err := io.ReadFull(header, word[:]); err != nil || word != [2]byte{0xff, 0xd8} {
		return 0
	}

	for {
		prefix, err := header.ReadByte()
		if err != nil || prefix != 0xff {
			return 0
		}
		marker, err := header.ReadByte()
		for err == nil && marker == 0xff {
			marker, err = header.ReadByte()
		}
		if err != nil || marker == 0xda || marker == 0xd9 {
			return 0
		}
		if _, err := io.ReadFull(header, word[:]); err != nil {
			return 0
		}
		length := int(binary.BigEndian.Uint16(word[:])) - 2
		if length < 0 {
			return 0
		}
		if marker != 0xe1 {
			if _, err := header.Discard(length); err != nil {
				return 0
			}
			continue
		}

		segment := make([]byte, length)
		if _, err := io.ReadFull(header, segment); err != nil {
			return 0
		}
		if len(segment) >= 6 && string(segment[:6]) == "Exif\x00\x00" {
			return exifOrientation(segment[6:])
		}
	}
}

func exifOrientation(tiffHeader []byte) uint16 {
	if len(tiffHeader) < 8 {
		return 0
	}
	var order binary.ByteOrder
	switch string(tiffHeader[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
		order = binary.BigEndian
	default:
		return 0
	}
	offset := order.Uint32(tiffHeader[4:8])
	if order.Uint16(tiffHeader[2:4]) != 42 || offset < 8 || offset > uint32(len(tiffHeader)-2) {
		return 0
	}
	directory := tiffHeader[offset:]
	count := int(order.Uint16(directory))
	entries := directory[2:]
	if count > len(entries)/12 {
		return 0
	}
	for i := 0; i < count; i++ {
		entry := entries[i*12 : (i+1)*12]
		if order.Uint16(entry) == 0x0112 && order.Uint16(entry[2:4]) == 3 && order.Uint32(entry[4:8]) == 1 {
			return order.Uint16(entry[8:10])
		}
	}
	return 0
}

// Map display coordinates back to the JPEG pixels without a second full-size image.
type orientedThumbnail struct {
	image.Image
	orientation uint16
}

func (img orientedThumbnail) Bounds() image.Rectangle {
	bounds := img.Image.Bounds()
	if img.orientation >= 5 {
		return image.Rect(0, 0, bounds.Dy(), bounds.Dx())
	}
	return image.Rect(0, 0, bounds.Dx(), bounds.Dy())
}

func (img orientedThumbnail) At(x, y int) color.Color {
	if !image.Pt(x, y).In(img.Bounds()) {
		return color.NRGBA{}
	}
	bounds := img.Image.Bounds()
	lastX, lastY := bounds.Dx()-1, bounds.Dy()-1
	switch img.orientation {
	case 2:
		x = lastX - x
	case 3:
		x, y = lastX-x, lastY-y
	case 4:
		y = lastY - y
	case 5:
		x, y = y, x
	case 6:
		x, y = y, lastY-x
	case 7:
		x, y = lastX-y, lastY-x
	case 8:
		x, y = lastX-y, x
	}
	return img.Image.At(bounds.Min.X+x, bounds.Min.Y+y)
}

func resizeThumbnail(img image.Image, width, height int, mode string) (*image.NRGBA, error) {
	source := img.Bounds()
	if source.Empty() || width < 0 || height < 0 || (width == 0 && height == 0) {
		return nil, errors.New("invalid thumbnail dimensions")
	}
	if width > maxThumbnailDimension || height > maxThumbnailDimension {
		return nil, errThumbnailSize
	}

	srcWidth, srcHeight := float64(source.Dx()), float64(source.Dy())
	scaleToPixels := func(value float64) int { return max(1, int(math.Round(value))) }
	var fillSmallSource bool

	switch {
	case width == 0:
		width = scaleToPixels(min(float64(maxThumbnailDimension+1), float64(height)*srcWidth/srcHeight))
	case height == 0:
		height = scaleToPixels(min(float64(maxThumbnailDimension+1), float64(width)*srcHeight/srcWidth))
	case mode == "f":
		if source.Dx() <= width && source.Dy() <= height {
			width, height = source.Dx(), source.Dy()
		} else if float64(width)/srcWidth < float64(height)/srcHeight {
			height = max(1, int(float64(width)*srcHeight/srcWidth))
		} else {
			width = max(1, int(float64(height)*srcWidth/srcHeight))
		}
	case source.Dx() < 100 && source.Dy() < 100:
		fillSmallSource = true
	default:
		cropWidth := scaleToPixels(min(srcWidth, srcHeight*float64(width)/float64(height)))
		cropHeight := scaleToPixels(min(srcHeight, srcWidth*float64(height)/float64(width)))
		offset := thumbnailCropOffset(source.Dx()-cropWidth, source.Dy()-cropHeight, mode)
		source = image.Rect(0, 0, cropWidth, cropHeight).Add(source.Min.Add(offset))
	}
	if width > maxThumbnailDimension || height > maxThumbnailDimension || width > maxThumbnailPixels/height {
		return nil, errThumbnailSize
	}

	thumb := image.NewNRGBA(image.Rect(0, 0, width, height))
	switch {
	case fillSmallSource:
		// Scale before clipping small images to avoid rounding a source crop down to a few pixels.
		// Drawing into the clipped destination avoids allocating a larger intermediate image.
		scale := max(float64(width)/srcWidth, float64(height)/srcHeight)
		scaledWidth, scaledHeight := scaleToPixels(srcWidth*scale), scaleToPixels(srcHeight*scale)
		offset := thumbnailCropOffset(scaledWidth-width, scaledHeight-height, mode)
		scaled := image.Rect(0, 0, scaledWidth, scaledHeight).Sub(offset)
		draw.ApproxBiLinear.Scale(thumb, scaled, img, source, draw.Src, nil)
	case source.Size() == thumb.Bounds().Size():
		draw.Copy(thumb, image.Point{}, img, source, draw.Src, nil)
	case width > maxThumbnailKernelPixels/source.Dy() || max(source.Dx(), source.Dy()) > 1<<16:
		// BiLinear uses a float64 buffer across the destination width and source height.
		draw.ApproxBiLinear.Scale(thumb, thumb.Bounds(), img, source, draw.Src, nil)
	default:
		draw.BiLinear.Scale(thumb, thumb.Bounds(), img, source, draw.Src, nil)
	}
	return thumb, nil
}

func thumbnailCropOffset(extraWidth, extraHeight int, mode string) image.Point {
	top := extraHeight / 2
	switch mode {
	case "t":
		top = 0
	case "b":
		top = extraHeight
	}
	return image.Pt(extraWidth/2, top)
}

func thumbnailEncoder(contentType string) (string, func(io.Writer, image.Image) error) {
	switch contentType {
	case "image/jpeg":
		return contentType, func(w io.Writer, img image.Image) error {
			return jpeg.Encode(w, img, &jpeg.Options{Quality: 95})
		}
	case "image/gif":
		return contentType, func(w io.Writer, img image.Image) error { return gif.Encode(w, img, nil) }
	case "image/tiff":
		return contentType, func(w io.Writer, img image.Image) error {
			return tiff.Encode(w, img, &tiff.Options{Compression: tiff.Deflate, Predictor: true})
		}
	case "image/bmp":
		return contentType, bmp.Encode
	default:
		return "image/png", png.Encode
	}
}
