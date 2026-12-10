from pathlib import Path
from subprocess import run

from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


PUBLIC = Path(__file__).resolve().parents[1] / 'public'
PHOTO = PUBLIC / 'photographs' / 'still-water.webp'
MEDIA = PUBLIC / 'media'


def build_pdf():
    pdf = canvas.Canvas(str(MEDIA / 'field-notes.pdf'), pagesize=(560, 680), invariant=True)
    pdf.setTitle('Alpine field notes')
    pdf.setAuthor('Stillglide')
    pdf.setFillColor(HexColor('#202923'))
    pdf.setFont('Times-Roman', 43)
    pdf.drawString(44, 595, 'Alpine field notes')
    pdf.drawImage(ImageReader(PHOTO), 44, 240, 472, 313)
    pdf.setFont('Helvetica-Bold', 13)
    pdf.drawString(44, 206, 'Still water')
    note = pdf.beginText(44, 180)
    note.setFont('Helvetica', 12)
    note.setLeading(19)
    note.textLines([
        'The far slope stays pale under cloud, while the near water turns dark green.',
        'Compare the edge of the forest with its reflection.',
    ])
    pdf.drawText(note)
    pdf.setFont('Helvetica', 10)
    pdf.drawString(44, 49, 'Stillglide')
    pdf.showPage()
    pdf.save()


def build_video():
    zoom = 'zoompan=z=1+on/1200:x=iw/2-iw/zoom/2:y=ih/2-ih/zoom/2:d=120:s=768x512:fps=24'
    run([
        'ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', str(PHOTO),
        '-vf', zoom, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        '-crf', '22', '-movflags', '+faststart', str(MEDIA / 'lake-study.mp4'),
    ], check=True)


def build_audio():
    run([
        'ffmpeg', '-v', 'error', '-nostdin', '-y', '-f', 'lavfi',
        '-i', 'anoisesrc=color=pink:amplitude=0.12:duration=5:sample_rate=44100:seed=73',
        '-af', 'highpass=f=80,lowpass=f=760,afade=t=in:d=0.75,afade=t=out:st=4:d=1',
        '-c:a', 'libmp3lame', '-b:a', '64k', str(MEDIA / 'ambient-study.mp3'),
    ], check=True)


if __name__ == '__main__':
    MEDIA.mkdir(exist_ok=True)
    build_pdf()
    build_video()
    build_audio()
