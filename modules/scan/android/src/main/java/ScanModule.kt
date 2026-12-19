package dev.scaniq

import android.app.Activity
import android.content.*
import android.graphics.*
import android.graphics.pdf.*
import android.net.Uri
import androidx.core.content.FileProvider
import com.google.mlkit.vision.documentscanner.*
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.google.android.gms.tasks.Tasks
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.Promise
import java.io.File
import java.util.UUID

class ExportProvider : FileProvider()
class ScanModule : Module() {
 private val ctx get() = requireNotNull(appContext.reactContext)
 private var pending: Promise? = null
 private fun save(b: Bitmap): String {
   val f=File(ctx.filesDir,UUID.randomUUID().toString()+".jpg")
   f.outputStream().use { check(b.compress(Bitmap.CompressFormat.JPEG,94,it)) }
   b.recycle()
   return Uri.fromFile(f).toString()
 }
 private fun load(s:String):Bitmap {
   val uri=Uri.parse(s)
   if(android.os.Build.VERSION.SDK_INT<28) return ctx.contentResolver.openInputStream(uri).use {requireNotNull(BitmapFactory.decodeStream(it))}
   val src=ImageDecoder.createSource(ctx.contentResolver,uri)
   return ImageDecoder.decodeBitmap(src){ decoder,info,_ ->
     decoder.allocator=ImageDecoder.ALLOCATOR_SOFTWARE
     val side=maxOf(info.size.width,info.size.height)
     if(side>2400) decoder.setTargetSize(info.size.width*2400/side,info.size.height*2400/side)
   }
 }
 private fun render(uri:Uri):List<String> {
   return requireNotNull(ctx.contentResolver.openFileDescriptor(uri,"r")).use { fd ->
    PdfRenderer(fd).use { pdf ->
     require(pdf.pageCount in 1..20){"Import 1–20 pages"}
     (0 until pdf.pageCount).map { i -> pdf.openPage(i).use { p ->
       val scale=2200f/maxOf(p.width,p.height)
       val b=Bitmap.createBitmap((scale*p.width).toInt(),(scale*p.height).toInt(),Bitmap.Config.ARGB_8888)
       b.eraseColor(Color.WHITE)
       p.render(b,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
       save(b)
     }}
    }
   }
 }
 override fun definition()=ModuleDefinition {
   Name("ScanKit")
   AsyncFunction("state"){ key:String, value:String? ->
     ctx.openOrCreateDatabase("scan.db",0,null).use { db ->
       db.execSQL("CREATE TABLE IF NOT EXISTS library(k TEXT PRIMARY KEY,v TEXT)")
       if(value!=null) db.execSQL("INSERT OR REPLACE INTO library VALUES(?,?)",arrayOf(key,value))
       if(value!=null) null else {
         val result=StringBuilder()
         var offset=1
         while(true) {
           val part=db.rawQuery("SELECT substr(v,?,200000) FROM library WHERE k=?",arrayOf(offset.toString(),key)).use {
             if(it.moveToFirst()) it.getString(0) else ""
           }
           if(part.isEmpty()) break
           result.append(part)
           offset+=200000
         }
         result.toString().ifEmpty { null }
       }
     }
   }
   AsyncFunction("copy"){ text:String ->
     (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("ScanIQ",text))
   }
   AsyncFunction("capture"){ pdf:Boolean,p:Promise ->
     val a=requireNotNull(appContext.currentActivity)
     pending=p
     if(pdf) a.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).setType("application/pdf"),6402)
     else {
       val options=GmsDocumentScannerOptions.Builder().setGalleryImportAllowed(true).setPageLimit(20)
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG).setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL).build()
       GmsDocumentScanning.getClient(options).getStartScanIntent(a)
        .addOnSuccessListener { try { a.startIntentSenderForResult(it,6401,null,0,0,0) } catch(e:Exception){p.reject("SCAN","Use manual camera",e)} }
        .addOnFailureListener {p.reject("SCAN","Scanner unavailable. Try manual camera.",it)}
     }
   }
   OnActivityResult { _,r ->
     if(r.requestCode in 6401..6402){
       val p=pending
       pending=null
       Thread {
         try {
           val pages=if(r.resultCode!=Activity.RESULT_OK) emptyList()
           else if(r.requestCode==6402) render(requireNotNull(r.data?.data))
           else GmsDocumentScanningResult.fromActivityResultIntent(r.data)?.pages.orEmpty().map {save(load(it.imageUri.toString()))}
           p?.resolve(pages)
         }catch(e:Exception){p?.reject("IMPORT","Cannot read pages. Check file and page limit.",e)}
       }.start()
     }
   }
   AsyncFunction("ocr"){ s:String ->
     val client=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
     try { Tasks.await(client.process(InputImage.fromFilePath(ctx,Uri.parse(s)))).text } finally {client.close()}
   }
   AsyncFunction("edit"){ s:String, mode:String ->
     val b=load(s)
     val rotate=mode=="Rotate"
     val out=Bitmap.createBitmap(if(rotate)b.height else b.width,if(rotate)b.width else b.height,Bitmap.Config.ARGB_8888)
     val c=Canvas(out)
     if(rotate){c.translate(out.width.toFloat(),0f);c.rotate(90f)}
     val m=ColorMatrix()
     if(mode in listOf("Mono","B&W"))m.setSaturation(0f)
     if(mode=="Color")m.setSaturation(1.4f)
     val k=when(mode){"B&W"->50f;"Contrast"->1.5f;"Enhance"->1.2f;else->1f}
     val t=(1-k)*128+when(mode){"Light","Enhance"->22;"Dark"->-22;else->0}
     m.postConcat(ColorMatrix(floatArrayOf(k,0f,0f,0f,t,0f,k,0f,0f,t,0f,0f,k,0f,t,0f,0f,0f,1f,0f)))
     c.drawBitmap(b,0f,0f,Paint().apply{colorFilter=ColorMatrixColorFilter(m)})
     b.recycle()
     save(out)
   }
   AsyncFunction("share"){ pages:List<String>,ext:String,body:String ->
     val dir=File(ctx.cacheDir,"exports").apply{mkdirs()}
     dir.listFiles()?.forEach {it.delete()}
     val f=File(dir,"ScanIQ."+ext)
     if(ext=="pdf") {
       val pdf=PdfDocument()
       try {
         pages.forEachIndexed { i,s ->
           val b=load(s)
           try {
             val page=pdf.startPage(PdfDocument.PageInfo.Builder(595,842,i+1).create())
             try {
               val k=minOf(595f/b.width,842f/b.height)
               page.canvas.drawBitmap(b,null,RectF(0f,0f,b.width*k,b.height*k),null)
             } finally {
               pdf.finishPage(page)
             }
           } finally {
             b.recycle()
           }
         }
         f.outputStream().use { stream -> pdf.writeTo(stream) }
       } finally {
         pdf.close()
       }
     } else if(ext=="jpg") {
       File(requireNotNull(Uri.parse(pages.first()).path)).copyTo(f)
     } else {
       f.writeText(body)
     }
     val uri=FileProvider.getUriForFile(ctx,ctx.packageName+".exports",f)
     val intent=Intent(Intent.ACTION_SEND).setType(ctx.contentResolver.getType(uri) ?: "application/octet-stream").putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
     requireNotNull(appContext.currentActivity).startActivity(Intent.createChooser(intent,"Share copy"))
   }
 }
}
