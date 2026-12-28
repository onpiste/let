@testable import Runlet
import XCTest

final class JSONValueTests: XCTestCase {
    func testParsesEveryKindOfValue() {
        let text = #"{"s":"é\n","t":true,"f":false,"one":1,"zero":0,"d":1.5,"n":null,"a":[1,"1",{}]}"#
        XCTAssertEqual(JSONValue.parse(text), .object([
            "s": .string("é\n"), "t": .bool(true), "f": .bool(false),
            "one": .number(1), "zero": .number(0), "d": .number(1.5), "n": .null,
            "a": .array([.number(1), .string("1"), .object([:])])
        ]))
    }

    func testParsesBareValuesAndRejectsBrokenOnes() {
        XCTAssertEqual(JSONValue.parse("true"), .bool(true))
        XCTAssertEqual(JSONValue.parse("null"), .null)
        XCTAssertNil(JSONValue.parse("{"))
    }

    func testParsesWhatItSerialized() {
        let value = JSONValue.object([
            "createdAt": .number(1_766_000_000_123), "parts": .array([.bool(false), .null])
        ])
        XCTAssertEqual(JSONValue.parse(value.serialized()), value)
    }
}
