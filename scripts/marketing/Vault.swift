import Foundation
import Security
// Tokens never appear in argv, console output or project files. "get" is consumed by the local worker over a pipe.
let args=CommandLine.arguments
guard args.count==3, ["instagram","youtube","tiktok","facebook"].contains(args[2]) else {exit(2)}
let query:[String:Any]=[kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"com.ncsw.workshop.analytics",kSecAttrAccount as String:args[2]]
var status:OSStatus=errSecParam
switch args[1] {
case "get":
    var find=query
    find[kSecReturnData as String]=true
    var value:CFTypeRef?
    status=SecItemCopyMatching(find as CFDictionary,&value)
    if status==errSecSuccess, let bytes=value as? Data {FileHandle.standardOutput.write(bytes)}
case "put":
    let data=FileHandle.standardInput.readDataToEndOfFile()
    guard data.count>1 && data.count<50000 else {exit(2)}
    let change=[kSecValueData as String:data]
    status=SecItemUpdate(query as CFDictionary,change as CFDictionary)
    if status==errSecItemNotFound {
       status=SecItemAdd(query.merging(change){_,new in new} as CFDictionary,nil)
    }
case "delete":status=SecItemDelete(query as CFDictionary)
default:exit(2)
}
exit(status==errSecSuccess ? 0 : (status==errSecItemNotFound ? 3 : 1))
